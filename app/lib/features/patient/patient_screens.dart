import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/models.dart';
import '../../core/providers.dart';
import '../../core/widgets.dart';
import '../reminders/reminders.dart';

class TreatmentsScreen extends ConsumerWidget {
  final String? patientId;
  const TreatmentsScreen({super.key, this.patientId});
  @override
  Widget build(BuildContext context, WidgetRef ref) => PageBody(
    children: [
      SectionHeading(
        patientId == null ? 'Your treatments' : 'Treatment history',
        patientId == null
            ? 'Your care plan, all in one place.'
            : 'Only treatments prescribed by you are shown.',
      ),
      if (patientId == null)
        InfoCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('Stay on track with audible reminders'),
              TextButton.icon(
                onPressed: () => context.go('/patient/profile'),
                icon: const Icon(Icons.notifications_active_outlined),
                label: const Text('Set up reminders'),
              ),
            ],
          ),
        ),
      RemoteList<Prescription>(
        load: () async {
          final repo = ref.read(repositoryProvider);
          final user = ref.read(sessionProvider).user;
          final reminders = ref.read(reminderProvider);
          final list = await repo.prescriptions(patientId);
          if (patientId == null) {
            if (user != null) {
              try {
                await reminders.reconcile(user.id, list, await repo.doses());
              } catch (e) {
                if (context.mounted) {
                  showMessage(
                    context,
                    'Treatments loaded; reminder sync failed. $e',
                  );
                }
              }
            }
          }
          return list;
        },
        empty:
            'No treatments yet. Your prescribed care will appear here after your consultation.',
        builder: (list) =>
            Column(children: list.map((p) => TreatmentCard(p)).toList()),
      ),
    ],
  );
}

class TreatmentCard extends StatelessWidget {
  final Prescription prescription;
  const TreatmentCard(this.prescription, {super.key});
  @override
  Widget build(BuildContext context) {
    final p = prescription;
    return InfoCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.medication_outlined),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  'Treatment · ${p.start}',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
              StatusBadge(p.status(AppClock.today)),
            ],
          ),
          Text('Dr. ${p.doctor}'),
          const SizedBox(height: 12),
          Text('${p.start} — ${p.end} · ${p.duration} days'),
          Text('${p.medicines.length} medicines'),
          if (p.followUp != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(
                'Follow-up: ${p.followUp} · Contact reception to book.',
              ),
            ),
          ExpansionTile(
            tilePadding: EdgeInsets.zero,
            title: const Text('View medicines & instructions'),
            children: [
              if (p.instructions.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(bottom: 16),
                  child: Text('Treatment instructions: ${p.instructions}'),
                ),
              for (final m in p.medicines)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.medication_liquid_outlined),
                  title: Text('${m.name} ${m.strength}'),
                  subtitle: Text(
                    '${m.dosage}\nDaily at ${m.times.join(', ')}${m.instructions.isEmpty ? '' : '\n${m.instructions}'}',
                  ),
                ),
              const Text(
                'Dates include both the start and end day. Follow-up dates are suggested reviews, not confirmed appointments.',
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class DosesScreen extends ConsumerStatefulWidget {
  final bool history;
  const DosesScreen({super.key, this.history = false});
  @override
  ConsumerState<DosesScreen> createState() => _DosesScreenState();
}

class _DosesScreenState extends ConsumerState<DosesScreen> {
  final listKey = GlobalKey<RemoteListState<DoseRecord>>();
  final saving = <String>{};
  String filter = 'all';
  Future<List<DoseRecord>> load() async {
    final repo = ref.read(repositoryProvider);
    final user = ref.read(sessionProvider).user;
    final reminders = ref.read(reminderProvider);
    final doses = await repo.doses(history: widget.history);
    if (!widget.history) {
      if (user != null) {
        try {
          await reminders.reconcile(user.id, await repo.prescriptions(), doses);
        } catch (e) {
          if (mounted) {
            showMessage(context, 'Doses loaded; reminder sync failed. $e');
          }
        }
      }
    }
    return doses;
  }

  Future<void> mark(DoseRecord dose) async {
    setState(() => saving.add(dose.id));
    try {
      final updated = await ref.read(repositoryProvider).markTaken(dose);
      if (!mounted) return;
      // Display only the server-confirmed result, even if subsequent reconciliation fails.
      listKey.currentState?.updateData(
        (data) => data.map((d) => d.id == updated.id ? updated : d).toList(),
      );
      showMessage(context, 'Dose recorded as taken.');
      await listKey.currentState?.refresh();
    } catch (e) {
      if (mounted) showMessage(context, e);
    } finally {
      if (mounted) setState(() => saving.remove(dose.id));
    }
  }

  @override
  Widget build(BuildContext context) => PageBody(
    children: [
      SectionHeading(
        widget.history ? 'Dose history' : 'Today’s doses',
        widget.history
            ? 'A record of your medication routine.'
            : '${AppClock.today} · ${AppClock.zone.name}',
      ),
      if (widget.history)
        Padding(
          padding: const EdgeInsets.only(bottom: 16),
          child: DropdownButtonFormField<String>(
            initialValue: filter,
            decoration: const InputDecoration(labelText: 'Show status'),
            items: [
              'all',
              'taken',
              'pending',
              'missed',
              'skipped',
            ].map((s) => DropdownMenuItem(value: s, child: Text(s))).toList(),
            onChanged: (v) => setState(() => filter = v!),
          ),
        ),
      RemoteList<DoseRecord>(
        key: listKey,
        load: load,
        empty: widget.history
            ? 'No dose history yet.'
            : 'No doses scheduled today.',
        builder: (doses) {
          final visible = doses
              .where(
                (d) => !widget.history || filter == 'all' || d.status == filter,
              )
              .toList();
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (!widget.history)
                InfoCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '${doses.where((d) => d.status == 'taken').length} of ${doses.length} doses taken',
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                      const SizedBox(height: 12),
                      LinearProgressIndicator(
                        value:
                            doses.where((d) => d.status == 'taken').length /
                            doses.length,
                      ),
                    ],
                  ),
                ),
              if (visible.isEmpty) const Text('No doses match this filter.'),
              for (final d in visible)
                InfoCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              widget.history
                                  ? timestamp(d.scheduledAt)
                                  : clockTime(d.scheduledAt),
                              style: Theme.of(context).textTheme.titleLarge,
                            ),
                          ),
                          StatusBadge(d.status),
                        ],
                      ),
                      Text(
                        '${d.medicine.name} ${d.medicine.strength}',
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                      Text(d.medicine.dosage),
                      if (d.medicine.instructions.isNotEmpty)
                        Text(d.medicine.instructions),
                      if (d.takenAt != null)
                        Text('Taken ${timestamp(d.takenAt!)}'),
                      if (!widget.history &&
                          d.status != 'taken' &&
                          AppDate.of(
                                AppClock.local(d.scheduledAt),
                              ).compareTo(AppClock.today) ==
                              0)
                        Padding(
                          padding: const EdgeInsets.only(top: 12),
                          child: FilledButton.icon(
                            onPressed: saving.contains(d.id)
                                ? null
                                : () => mark(d),
                            icon: const Icon(Icons.check),
                            label: Text(
                              saving.contains(d.id)
                                  ? 'Saving…'
                                  : 'Mark as taken',
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
            ],
          );
        },
      ),
      if (widget.history)
        const Text(
          'Pending doses become missed on the next calendar day. Historical records cannot be changed.',
        ),
    ],
  );
}
