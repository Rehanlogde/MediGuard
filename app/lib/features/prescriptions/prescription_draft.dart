import '../../core/models.dart';

class PrescriptionDraft {
  final String patientId, instructions;
  final AppDate start, end;
  final int? interval;
  final List<Medicine> items;
  PrescriptionDraft({
    required this.patientId,
    required this.start,
    required this.end,
    this.instructions = '',
    this.interval,
    required this.items,
  });
  String? validate() {
    if (!RegExp(
      r'^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$',
    ).hasMatch(patientId)) {
      return 'Select a patient.';
    }
    final days = start.daysUntil(end) + 1;
    if (days < 1 || days > 366) {
      return 'Treatment must last 1–366 inclusive days.';
    }
    if (interval != null && (interval! < 1 || interval! > 365)) {
      return 'Follow-up interval must be 1–365 days.';
    }
    if (items.isEmpty || items.length > 30) return 'Include 1–30 medicines.';
    for (final item in items) {
      if (item.name.trim().isEmpty || item.dosage.trim().isEmpty) {
        return 'Each medicine needs a name and dosage.';
      }
      if (item.times.isEmpty ||
          item.times.length > 24 ||
          item.times.toSet().length != item.times.length ||
          item.times.any(
            (t) => !RegExp(r'^([01]\d|2[0-3]):[0-5]\d$').hasMatch(t),
          )) {
        return 'Choose 1–24 distinct daily times per medicine.';
      }
    }
    return null;
  }

  Json toJson() => {
    'patientId': patientId,
    'startDate': '$start',
    'endDate': '$end',
    'visitIntervalDays': interval,
    'instructions': instructions,
    'items': items.map((m) => m.toJson()).toList(),
  };
}
