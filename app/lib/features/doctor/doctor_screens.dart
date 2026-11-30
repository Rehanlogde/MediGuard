import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/api.dart';
import '../../core/models.dart';
import '../../core/providers.dart';
import '../../core/widgets.dart';
import '../reminders/reminders.dart';

class QueueScreen extends ConsumerStatefulWidget {
  const QueueScreen({super.key});
  @override
  ConsumerState<QueueScreen> createState() => _QueueScreenState();
}

class _QueueScreenState extends ConsumerState<QueueScreen>
    with WidgetsBindingObserver {
  AppDate date = AppClock.today;
  final listKey = GlobalKey<RemoteListState<Appointment>>();
  final busy = <String>{};
  Timer? timer;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    startPolling();
  }

  void startPolling() {
    timer?.cancel();
    timer = Timer.periodic(const Duration(seconds: 30), (_) {
      if (ModalRoute.of(context)?.isCurrent == true &&
          listKey.currentState?.loading == false) {
        listKey.currentState?.refresh();
      }
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      listKey.currentState?.refresh();
      startPolling();
    } else {
      timer?.cancel();
    }
  }

  @override
  void dispose() {
    timer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  Future<void> transition(Appointment appointment, String status) async {
    setState(() => busy.add(appointment.id));
    try {
      await ref
          .read(repositoryProvider)
          .updateAppointment(appointment.id, status);
    } catch (e) {
      if (mounted) {
        showMessage(
          context,
          e is ApiFailure && e.status == 409
              ? 'This appointment changed. The queue has been refreshed.'
              : e,
        );
      }
    } finally {
      if (mounted) {
        setState(() => busy.remove(appointment.id));
        await listKey.currentState?.refresh();
      }
    }
  }

  @override
  Widget build(BuildContext context) => PageBody(
    children: [
      const SectionHeading(
        'Your appointment queue',
        'A clear view of the day ahead.',
      ),
      OutlinedButton.icon(
        onPressed: () async {
          final selected = await showDatePicker(
            context: context,
            initialDate: date.calendar,
            firstDate: DateTime(2020),
            lastDate: DateTime(2100),
          );
          if (selected != null && mounted) {
            setState(() => date = AppDate.of(selected));
            listKey.currentState?.refresh();
          }
        },
        icon: const Icon(Icons.calendar_month_outlined),
        label: Text('$date'),
      ),
      const SizedBox(height: 8),
      const Text('Updates every 30 seconds while visible.'),
      RemoteList<Appointment>(
        key: listKey,
        load: () => ref.read(repositoryProvider).appointments(date),
        empty: 'No appointments for this date.',
        builder: (list) => Column(
          children: [
            for (final a in list)
              InfoCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        CircleAvatar(child: Text(a.queue?.toString() ?? '–')),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Text(
                            a.patientName,
                            style: Theme.of(context).textTheme.titleLarge,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text('${clockTime(a.scheduledAt)} · ${AppClock.zone.name}'),
                    if (a.reason.isNotEmpty) Text(a.reason),
                    StatusBadge(a.status),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        if (a.status == 'queued')
                          FilledButton(
                            onPressed: busy.contains(a.id)
                                ? null
                                : () => transition(a, 'in_progress'),
                            child: const Text('Start consultation'),
                          ),
                        if (a.status == 'in_progress') ...[
                          FilledButton(
                            onPressed: () =>
                                context.push('/doctor/prescribe', extra: a),
                            child: const Text('Write prescription'),
                          ),
                          OutlinedButton(
                            onPressed: busy.contains(a.id)
                                ? null
                                : () => transition(a, 'completed'),
                            child: const Text('Complete visit'),
                          ),
                        ],
                      ],
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    ],
  );
}

class PatientsScreen extends ConsumerWidget {
  const PatientsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => PageBody(
    children: [
      const SectionHeading(
        'Your patients',
        'People you have prescribed treatment for.',
      ),
      OutlinedButton.icon(
        onPressed: () => context.push('/doctor/prescribe'),
        icon: const Icon(Icons.add),
        label: const Text('New prescription / patient lookup'),
      ),
      RemoteList<Patient>(
        load: () => ref.read(repositoryProvider).patients(),
        empty: 'Your treated patients will appear here.',
        builder: (list) => Column(
          children: [
            for (final p in list)
              InfoCard(
                child: ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(p.name),
                  subtitle: Text(
                    '${p.email}\n${p.phone}\n${p.treatments} treatments${p.lastTreated == null ? '' : '\nLast treated ${timestamp(p.lastTreated!)}'}',
                  ),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => context.push('/doctor/patients/${p.id}'),
                ),
              ),
          ],
        ),
      ),
    ],
  );
}

class FollowUpsScreen extends ConsumerWidget {
  const FollowUpsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => PageBody(
    children: [
      const SectionHeading(
        'Follow-ups',
        'Upcoming review dates for your patients.',
      ),
      const Text('Review dates are not confirmed appointment bookings.'),
      RemoteList<FollowUp>(
        load: () => ref.read(repositoryProvider).followUps(),
        empty: 'No upcoming follow-ups.',
        builder: (list) => Column(
          children: [
            for (final f in list)
              InfoCard(
                child: ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.event_available_outlined),
                  title: Text(f.patientName),
                  subtitle: Text('${f.date}\n${f.instructions}'),
                ),
              ),
          ],
        ),
      ),
    ],
  );
}

class StatisticsScreen extends ConsumerWidget {
  const StatisticsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => PageBody(
    children: [
      const SectionHeading(
        'Practice overview',
        'Statistics for your authenticated doctor account.',
      ),
      RemoteList<DoctorStatistics>(
        load: () async => [await ref.read(repositoryProvider).statistics()],
        builder: (list) {
          final s = list.single;
          return Column(
            children: [
              for (final entry in {
                'Prescriptions · all time': s.prescriptions,
                'Patients treated · all time': s.patients,
                'Waiting in today’s queue': s.waiting,
                'Active treatments': s.active,
                'Follow-ups · today through next 7 days': s.followUps,
              }.entries)
                InfoCard(
                  child: Row(
                    children: [
                      Expanded(child: Text(entry.key)),
                      Text(
                        '${entry.value}',
                        style: Theme.of(context).textTheme.headlineMedium,
                      ),
                    ],
                  ),
                ),
            ],
          );
        },
      ),
    ],
  );
}
