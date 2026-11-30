import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:timezone/data/latest.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;
import '../../core/models.dart';

class AppClock {
  static void initialize() => tzdata.initializeTimeZones();
  static tz.Location get zone => tz.getLocation(
    const String.fromEnvironment('APP_TIMEZONE', defaultValue: 'Asia/Kolkata'),
  );
  static tz.TZDateTime get now => tz.TZDateTime.now(zone);
  static AppDate get today => AppDate.of(now);
  static tz.TZDateTime local(DateTime time) => tz.TZDateTime.from(time, zone);
}

class Reminder {
  final String key, title, body, route;
  final tz.TZDateTime at;
  const Reminder(this.key, this.at, this.title, this.body, this.route);
  int get id => stableId(key);
  static int stableId(String key) {
    var hash = 2166136261;
    for (final byte in utf8.encode(key)) {
      hash = ((hash ^ byte) * 16777619) & 0xffffffff;
    }
    return hash & 0x7fffffff;
  }
}

/// Pure scheduling policy: seven days, earliest 60 notifications, no invented dose IDs.
class ReminderPlanner {
  List<Reminder> plan(
    String account,
    List<Prescription> prescriptions,
    List<DoseRecord> todayDoses,
    tz.TZDateTime now,
  ) {
    final result = <String, Reminder>{};
    final candidates = <({String key, Medicine medicine, tz.TZDateTime at})>[];
    final today = AppDate.of(now);
    for (final p in prescriptions) {
      final occurrences = <String, int>{};
      // Content-based identity tolerates backend row ordering changes.
      for (final m in p.medicines) {
        final times = m.times.toSet().toList()..sort();
        final signature = jsonEncode([m.signature, times]);
        final ordinal = occurrences.update(
          signature,
          (n) => n + 1,
          ifAbsent: () => 0,
        );
        for (var day = 0; day < 7; day++) {
          final date = today.add(day);
          if (date.compareTo(p.start) < 0 || date.compareTo(p.end) > 0) {
            continue;
          }
          for (final time in times) {
            final parts = time.split(':').map(int.parse).toList();
            final at = date.at(now.location, parts[0], parts[1]);
            candidates.add((
              key: '$account|${p.id}|$signature|$ordinal|$date|$time',
              medicine: m,
              at: at,
            ));
          }
        }
      }
      if (p.followUp != null) {
        for (final days in [3, 1]) {
          final at = p.followUp!.add(-days).at(now.location, 9);
          if (at.isAfter(now) && at.isBefore(today.add(7).at(now.location))) {
            final key = '$account|${p.id}|followup|$days|${p.followUp}';
            result[key] = Reminder(
              key,
              at,
              'Upcoming follow-up',
              'Review date: ${p.followUp}. Contact reception to book.',
              '/patient/treatments',
            );
          }
        }
      }
    }
    for (final candidate in candidates) {
      if (!candidate.at.isAfter(now)) continue;
      final matches = todayDoses
          .where(
            (d) =>
                d.medicine.signature == candidate.medicine.signature &&
                d.scheduledAt.isAtSameMomentAs(candidate.at),
          )
          .toList();
      final localMatches = candidates
          .where(
            (c) =>
                c.medicine.signature == candidate.medicine.signature &&
                c.at.isAtSameMomentAs(candidate.at),
          )
          .length;
      // Ambiguous records are never guessed. Cancel only a unique confirmed match.
      if (matches.length == 1 &&
          localMatches == 1 &&
          matches.single.status == 'taken') {
        continue;
      }
      result[candidate.key] = Reminder(
        candidate.key,
        candidate.at,
        'Medication reminder',
        'Open MediGuard to review your scheduled dose.',
        '/patient/today',
      );
    }
    final sorted = result.values.toList()
      ..sort((a, b) {
        final time = a.at.compareTo(b.at);
        return time != 0 ? time : a.key.compareTo(b.key);
      });
    return sorted.take(60).toList();
  }
}

abstract interface class ReminderGateway {
  Future<void> cancelAll();
  Future<void> schedule(Reminder reminder);
}

class LocalReminderGateway implements ReminderGateway {
  final FlutterLocalNotificationsPlugin plugin =
      FlutterLocalNotificationsPlugin();
  bool get supported =>
      !kIsWeb &&
      (defaultTargetPlatform == TargetPlatform.android ||
          defaultTargetPlatform == TargetPlatform.iOS);
  void Function(String)? onTap;
  String? launchRoute;
  Future<void> initialize() async {
    if (!supported) return;
    await plugin.initialize(
      const InitializationSettings(
        android: AndroidInitializationSettings('ic_notification'),
        iOS: DarwinInitializationSettings(
          requestAlertPermission: false,
          requestBadgePermission: false,
          requestSoundPermission: false,
        ),
      ),
      onDidReceiveNotificationResponse: (response) {
        if (response.payload != null) onTap?.call(response.payload!);
      },
    );
    final launch = await plugin.getNotificationAppLaunchDetails();
    if (launch?.didNotificationLaunchApp == true) {
      launchRoute = launch?.notificationResponse?.payload;
    }
  }

  Future<bool> permissions({bool exact = false}) async {
    if (!supported) return false;
    final android = plugin
        .resolvePlatformSpecificImplementation<
          AndroidFlutterLocalNotificationsPlugin
        >();
    if (android != null) {
      final allowed = await android.requestNotificationsPermission() ?? false;
      if (exact) await android.requestExactAlarmsPermission();
      return allowed;
    }
    return await plugin
            .resolvePlatformSpecificImplementation<
              IOSFlutterLocalNotificationsPlugin
            >()
            ?.requestPermissions(alert: true, badge: true, sound: true) ??
        false;
  }

  @override
  Future<void> cancelAll() async {
    if (supported) await plugin.cancelAll();
  }

  @override
  Future<void> schedule(Reminder reminder) async {
    if (!supported) return;
    final exact =
        await plugin
            .resolvePlatformSpecificImplementation<
              AndroidFlutterLocalNotificationsPlugin
            >()
            ?.canScheduleExactNotifications() ??
        false;
    await plugin.zonedSchedule(
      reminder.id,
      reminder.title,
      reminder.body,
      reminder.at,
      const NotificationDetails(
        android: AndroidNotificationDetails(
          'mediguard_doses_v1',
          'Medication and follow-up reminders',
          channelDescription: 'Audible reminders for synchronized treatments',
          importance: Importance.high,
          priority: Priority.high,
          sound: RawResourceAndroidNotificationSound('mediguard_beep'),
          playSound: true,
        ),
        iOS: DarwinNotificationDetails(
          sound: 'mediguard_beep.wav',
          presentSound: true,
          presentAlert: true,
        ),
      ),
      androidScheduleMode: exact
          ? AndroidScheduleMode.exactAllowWhileIdle
          : AndroidScheduleMode.inexactAllowWhileIdle,
      payload: reminder.route,
    );
  }
}

/// Serializes reconciliation and cleanup so an in-flight refresh cannot restore a logged-out account's reminders.
class ReminderService {
  final ReminderGateway gateway;
  final ReminderPlanner planner;
  Future<void> _tail = Future.value();
  String? _account;
  int _generation = 0;
  ReminderService(this.gateway, {ReminderPlanner? planner})
    : planner = planner ?? ReminderPlanner();
  void activate(String account) {
    _account = account;
    _generation++;
  }

  Future<void> _enqueue(Future<void> Function() action) {
    final next = _tail.then((_) => action());
    _tail = next.catchError((Object _) {});
    return next;
  }

  Future<void> reconcile(
    String account,
    List<Prescription> prescriptions,
    List<DoseRecord> doses,
  ) {
    final generation = _generation;
    return _enqueue(() async {
      if (_account != account || generation != _generation) return;
      await gateway.cancelAll();
      for (final reminder in planner.plan(
        account,
        prescriptions,
        doses,
        AppClock.now,
      )) {
        if (_account != account || generation != _generation) break;
        await gateway.schedule(reminder);
      }
    });
  }

  Future<void> clear() {
    _account = null;
    _generation++;
    return _enqueue(gateway.cancelAll);
  }
}
