import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/models.dart';
import '../../core/providers.dart';
import '../../core/widgets.dart';
import '../reminders/reminders.dart';
import 'prescription_draft.dart';

class MedicineEditor {
  final name = TextEditingController(),
      strength = TextEditingController(),
      dosage = TextEditingController(),
      instructions = TextEditingController();
  final List<String> times = [];
  Medicine get value => Medicine(
    name: name.text,
    strength: strength.text,
    dosage: dosage.text,
    instructions: instructions.text,
    times: List.of(times)..sort(),
  );
  void dispose() {
    name.dispose();
    strength.dispose();
    dosage.dispose();
    instructions.dispose();
  }
}

class PrescriptionScreen extends ConsumerStatefulWidget {
  final Appointment? appointment;
  const PrescriptionScreen({super.key, this.appointment});
  @override
  ConsumerState<PrescriptionScreen> createState() => _PrescriptionScreenState();
}

class _PrescriptionScreenState extends ConsumerState<PrescriptionScreen> {
  final search = TextEditingController(),
      instructions = TextEditingController(),
      interval = TextEditingController();
  final medicines = [MedicineEditor()];
  List<Patient> results = [];
  String? patientId, patientName, error;
  AppDate start = AppClock.today, end = AppClock.today;
  bool busy = false, searching = false;
  @override
  void initState() {
    super.initState();
    patientId = widget.appointment?.patientId;
    patientName = widget.appointment?.patientName;
  }

  @override
  void dispose() {
    search.dispose();
    instructions.dispose();
    interval.dispose();
    for (final m in medicines) {
      m.dispose();
    }
    super.dispose();
  }

  Future<void> lookup() async {
    setState(() {
      searching = true;
      error = null;
    });
    try {
      final patients = await ref
          .read(repositoryProvider)
          .patients(search: search.text.trim());
      if (mounted) setState(() => results = patients);
    } catch (e) {
      if (mounted) setState(() => error = '$e');
    } finally {
      if (mounted) setState(() => searching = false);
    }
  }

  Future<void> chooseDate(bool first) async {
    final selected = await showDatePicker(
      context: context,
      initialDate: (first ? start : end).calendar,
      firstDate: DateTime(2020),
      lastDate: DateTime(2100),
    );
    if (selected != null && mounted) {
      setState(() {
        if (first) {
          start = AppDate.of(selected);
        } else {
          end = AppDate.of(selected);
        }
      });
    }
  }

  Future<void> review() async {
    final draft = PrescriptionDraft(
      patientId: patientId ?? '',
      start: start,
      end: end,
      instructions: instructions.text,
      interval: interval.text.trim().isEmpty
          ? null
          : int.tryParse(interval.text) ?? -1,
      items: medicines.map((m) => m.value).toList(),
    );
    final validation = draft.validate();
    if (validation != null) {
      setState(() => error = validation);
      return;
    }
    setState(() => error = null);
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Review prescription'),
        content: SizedBox(
          width: 500,
          child: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(patientName ?? ''),
                Text(
                  '$start — $end (${start.daysUntil(end) + 1} inclusive days)',
                ),
                for (final m in draft.items)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 10),
                    child: Text(
                      '${m.name} ${m.strength}\n${m.dosage} · ${m.times.join(', ')}\n${m.instructions}',
                    ),
                  ),
                Text('Treatment instructions: ${draft.instructions}'),
                Text(
                  draft.interval == null
                      ? 'No follow-up interval'
                      : 'Follow-up: ${end.add(draft.interval!)}',
                ),
                const SizedBox(height: 16),
                const Text(
                  'Saving creates the prescription. Complete the visit separately in Queue. Prescriptions cannot be edited or deleted in this version.',
                ),
              ],
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Edit'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Save prescription'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    setState(() => busy = true);
    try {
      await ref.read(repositoryProvider).createPrescription(draft);
      if (mounted) {
        showMessage(
          context,
          'Prescription saved. Complete the visit separately in Queue.',
        );
        context.pop();
      }
    } catch (e) {
      if (mounted) {
        setState(
          () => error =
              '$e\nIf the connection failed after sending, check this patient’s treatment history before saving again to avoid duplicates.',
        );
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !busy,
    child: AbsorbPointer(
      absorbing: busy,
      child: PageBody(
        children: [
          const SectionHeading(
            'New prescription',
            'Build a clear, time-specific treatment plan.',
          ),
          if (busy) const LinearProgressIndicator(),
          InfoCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  patientName == null
                      ? 'Select a patient'
                      : 'Patient: $patientName',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                if (widget.appointment == null) ...[
                  const SizedBox(height: 12),
                  TextField(
                    controller: search,
                    decoration: const InputDecoration(
                      labelText: 'Search name, phone or email',
                    ),
                    onSubmitted: (_) {
                      if (!searching) lookup();
                    },
                  ),
                  TextButton.icon(
                    onPressed: searching ? null : lookup,
                    icon: const Icon(Icons.search),
                    label: Text(searching ? 'Searching…' : 'Search patients'),
                  ),
                  for (final p in results)
                    ListTile(
                      title: Text(p.name),
                      subtitle: Text('${p.email} · ${p.phone}'),
                      selected: p.id == patientId,
                      onTap: () => setState(() {
                        patientId = p.id;
                        patientName = p.name;
                        results = [];
                      }),
                    ),
                ],
              ],
            ),
          ),
          InfoCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('Dates apply to every medicine'),
                Wrap(
                  spacing: 12,
                  children: [
                    OutlinedButton.icon(
                      onPressed: () => chooseDate(true),
                      icon: const Icon(Icons.calendar_today_outlined),
                      label: Text('Start: $start'),
                    ),
                    OutlinedButton.icon(
                      onPressed: () => chooseDate(false),
                      icon: const Icon(Icons.event_outlined),
                      label: Text('End: $end'),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: interval,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: 'Follow-up interval after end (optional)',
                    helperText: '1–365 days; a review date, not a booking',
                  ),
                ),
                const SizedBox(height: 16),
                TextField(
                  controller: instructions,
                  maxLines: 3,
                  decoration: const InputDecoration(
                    labelText: 'Overall treatment instructions',
                  ),
                ),
              ],
            ),
          ),
          for (final entry in medicines.asMap().entries)
            InfoCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'Medicine ${entry.key + 1}',
                          style: Theme.of(context).textTheme.titleLarge,
                        ),
                      ),
                      IconButton(
                        tooltip: 'Remove medicine',
                        onPressed: medicines.length == 1
                            ? null
                            : () => setState(() {
                                medicines.remove(entry.value);
                                entry.value.dispose();
                              }),
                        icon: const Icon(Icons.delete_outline),
                      ),
                    ],
                  ),
                  TextField(
                    controller: entry.value.name,
                    decoration: const InputDecoration(
                      labelText: 'Medicine name *',
                    ),
                  ),
                  const SizedBox(height: 14),
                  TextField(
                    controller: entry.value.strength,
                    decoration: const InputDecoration(
                      labelText: 'Strength (e.g. 500 mg)',
                    ),
                  ),
                  const SizedBox(height: 14),
                  TextField(
                    controller: entry.value.dosage,
                    decoration: const InputDecoration(
                      labelText: 'Dosage * (e.g. 1 tablet)',
                    ),
                  ),
                  const SizedBox(height: 14),
                  TextField(
                    controller: entry.value.instructions,
                    decoration: const InputDecoration(
                      labelText: 'Medicine instructions',
                    ),
                  ),
                  const SizedBox(height: 14),
                  Text('Daily times · ${AppClock.zone.name}'),
                  Wrap(
                    spacing: 8,
                    children: [
                      for (final time in entry.value.times)
                        InputChip(
                          label: Text(time),
                          onDeleted: () =>
                              setState(() => entry.value.times.remove(time)),
                        ),
                    ],
                  ),
                  TextButton.icon(
                    onPressed: entry.value.times.length >= 24
                        ? null
                        : () async {
                            final time = await showTimePicker(
                              context: context,
                              initialTime: const TimeOfDay(hour: 8, minute: 0),
                            );
                            if (time != null && context.mounted) {
                              final value =
                                  '${time.hour.toString().padLeft(2, '0')}:${time.minute.toString().padLeft(2, '0')}';
                              if (entry.value.times.contains(value)) {
                                showMessage(
                                  context,
                                  'That time is already selected.',
                                );
                              } else {
                                setState(() => entry.value.times.add(value));
                              }
                            }
                          },
                    icon: const Icon(Icons.add_alarm),
                    label: const Text('Add daily time'),
                  ),
                ],
              ),
            ),
          OutlinedButton.icon(
            onPressed: medicines.length >= 30
                ? null
                : () => setState(() => medicines.add(MedicineEditor())),
            icon: const Icon(Icons.add),
            label: const Text('Add medicine'),
          ),
          if (error != null)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 16),
              child: Text(
                error!,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
            ),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: busy ? null : review,
            child: Text(busy ? 'Saving prescription…' : 'Review prescription'),
          ),
        ],
      ),
    ),
  );
}
