import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/models.dart';
import '../../core/providers.dart';
import '../../core/widgets.dart';
import '../reminders/reminders.dart';

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => PageBody(
    children: [
      const SectionHeading(
        'Notifications',
        'Upcoming reviews from your clinic.',
      ),
      RemoteList<AppNotification>(
        load: () => ref.read(repositoryProvider).notifications(),
        empty: 'No notifications right now.',
        builder: (list) => Column(
          children: [
            for (final n in list)
              InfoCard(
                child: ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.notifications_outlined),
                  title: Text(n.title),
                  subtitle: Text('${n.date}\n${n.message}'),
                ),
              ),
          ],
        ),
      ),
      const Text(
        'Follow-up dates are not appointment bookings. Contact reception to arrange a visit.',
      ),
    ],
  );
}

class ProfileScreen extends ConsumerStatefulWidget {
  const ProfileScreen({super.key});
  @override
  ConsumerState<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends ConsumerState<ProfileScreen> {
  final name = TextEditingController(),
      phone = TextEditingController(),
      current = TextEditingController(),
      next = TextEditingController();
  bool busy = false, obscure = true;
  String? profileError;
  @override
  void initState() {
    super.initState();
    final user = ref.read(sessionProvider).user!;
    name.text = user.name;
    phone.text = user.phone;
    loadProfile();
  }

  Future<void> loadProfile() async {
    final session = ref.read(sessionProvider);
    setState(() {
      busy = true;
      profileError = null;
    });
    try {
      final user = await session.refreshProfile();
      if (mounted) {
        name.text = user.name;
        phone.text = user.phone;
      }
    } catch (e) {
      if (mounted) setState(() => profileError = '$e');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  void dispose() {
    name.dispose();
    phone.dispose();
    current.dispose();
    next.dispose();
    super.dispose();
  }

  Future<void> action(Future<void> Function() work, String success) async {
    setState(() => busy = true);
    try {
      await work();
      if (mounted) showMessage(context, success);
    } catch (e) {
      if (mounted) showMessage(context, e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> permissions(bool exact) async {
    final allow = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Enable medication reminders'),
        content: Text(
          exact
              ? 'Allow precise scheduling in Android settings for reminders near prescribed times. Without it, reminders use approximate delivery.'
              : 'MediGuard schedules audible reminders on this device for synchronized treatments. Notifications can appear on your lock screen. Sound and delivery depend on system settings.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Not now'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Continue'),
          ),
        ],
      ),
    );
    if (allow != true || !mounted) return;
    await action(
      () async {
        final granted = await ref
            .read(gatewayProvider)
            .permissions(exact: exact);
        if (!granted) {
          throw Exception(
            'Notifications are disabled or unsupported. Enable them in system settings.',
          );
        }
        final user = ref.read(sessionProvider).user!;
        final repo = ref.read(repositoryProvider);
        await ref
            .read(reminderProvider)
            .reconcile(user.id, await repo.prescriptions(), await repo.doses());
      },
      'Reminder schedules refreshed. Check sound and timing settings on your device.',
    );
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider), user = session.user;
    if (user == null) return const SizedBox.shrink();
    return PageBody(
      children: [
        if (busy) const LinearProgressIndicator(),
        if (profileError != null)
          InfoCard(
            child: Column(
              children: [
                Text('Could not load current profile: $profileError'),
                TextButton(
                  onPressed: loadProfile,
                  child: const Text('Retry profile'),
                ),
              ],
            ),
          ),
        SectionHeading(
          'Your profile',
          '${user.email} · ${user.isDoctor ? 'Doctor' : 'Patient'}',
        ),
        InfoCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextField(
                controller: name,
                enabled: !busy && profileError == null,
                decoration: const InputDecoration(labelText: 'Full name'),
              ),
              const SizedBox(height: 16),
              TextField(
                controller: phone,
                enabled: !busy && profileError == null,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(labelText: 'Phone'),
              ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: busy || profileError != null
                    ? null
                    : () {
                        if (name.text.trim().isEmpty) {
                          showMessage(context, 'Enter your full name.');
                          return;
                        }
                        action(
                          () => session.updateProfile(name.text, phone.text),
                          'Profile updated.',
                        );
                      },
                child: const Text('Save profile'),
              ),
            ],
          ),
        ),
        InfoCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Change password',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: 16),
              TextField(
                controller: current,
                obscureText: obscure,
                decoration: const InputDecoration(
                  labelText: 'Current password',
                ),
              ),
              const SizedBox(height: 16),
              TextField(
                controller: next,
                obscureText: obscure,
                decoration: InputDecoration(
                  labelText: 'New password',
                  helperText: 'At least 8 characters; at most 72 UTF-8 bytes',
                  suffixIcon: IconButton(
                    tooltip: 'Toggle password visibility',
                    onPressed: () => setState(() => obscure = !obscure),
                    icon: const Icon(Icons.visibility_outlined),
                  ),
                ),
              ),
              const SizedBox(height: 16),
              OutlinedButton(
                onPressed: busy
                    ? null
                    : () {
                        if (current.text.isEmpty ||
                            next.text.length < 8 ||
                            utf8.encode(next.text).length > 72) {
                          showMessage(
                            context,
                            'Enter the current password and a valid new password.',
                          );
                          return;
                        }
                        action(() async {
                          await session.changePassword(current.text, next.text);
                          current.clear();
                          next.clear();
                        }, 'Password updated.');
                      },
                child: const Text('Update password'),
              ),
            ],
          ),
        ),
        if (!user.isDoctor)
          InfoCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Reminders',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: 8),
                const Text(
                  'Open the app regularly to replenish reminders. The earliest 60 reminders within the next 7 days are scheduled. For frequent doses, this can cover less than a day. Follow-up reminders use 09:00, three days and one day before the review.',
                ),
                Text('Application timezone: ${AppClock.zone.name}'),
                TextButton(
                  onPressed: busy ? null : () => permissions(false),
                  child: const Text('Enable notifications & synchronize'),
                ),
                TextButton(
                  onPressed: busy ? null : () => permissions(true),
                  child: const Text('Allow precise timing (Android)'),
                ),
                OutlinedButton.icon(
                  onPressed: busy
                      ? null
                      : () => action(
                          () async {
                            final gateway = ref.read(gatewayProvider);
                            if (!gateway.supported) {
                              throw Exception(
                                'Local notifications require Android or iOS.',
                              );
                            }
                            await gateway.schedule(
                              Reminder(
                                '${user.id}|test',
                                AppClock.now.add(const Duration(seconds: 10)),
                                'MediGuard test reminder',
                                'Your reminder sound is working.',
                                '/patient/today',
                              ),
                            );
                          },
                          'Test scheduled for 10 seconds from now. Permissions must be enabled.',
                        ),
                  icon: const Icon(Icons.volume_up_outlined),
                  label: const Text('Test reminder sound'),
                ),
                const Text(
                  'Reminders are local notifications, not persistent ringing alarms. Silent mode, battery restrictions, force-stop and OS settings can prevent sound or delivery. New prescriptions reach this device when you refresh or reopen the app.',
                ),
              ],
            ),
          ),
        ListTile(
          leading: const Icon(Icons.notifications_outlined),
          title: const Text('Notifications'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => context.push('/notifications'),
        ),
        if (user.isDoctor)
          ListTile(
            leading: const Icon(Icons.insights_outlined),
            title: const Text('Doctor statistics'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => context.push('/doctor/statistics'),
          ),
        const SizedBox(height: 16),
        OutlinedButton.icon(
          onPressed: busy ? null : () => action(session.logout, 'Signed out.'),
          icon: const Icon(Icons.logout),
          label: const Text('Sign out'),
        ),
      ],
    );
  }
}
