import 'package:timezone/timezone.dart' as tz;

typedef Json = Map<String, dynamic>;
String text(Json j, String key) => j[key]?.toString() ?? '';
int count(dynamic value) => int.tryParse('$value') ?? 0;

/// Calendar values deliberately never pass through device-local/UTC conversion.
class AppDate implements Comparable<AppDate> {
  final int year, month, day;
  const AppDate(this.year, this.month, this.day);
  factory AppDate.parse(String value) {
    final p = value.substring(0, 10).split('-').map(int.parse).toList();
    return AppDate(p[0], p[1], p[2]);
  }
  factory AppDate.of(DateTime value) =>
      AppDate(value.year, value.month, value.day);
  DateTime get calendar => DateTime.utc(year, month, day);
  AppDate add(int days) => AppDate.of(calendar.add(Duration(days: days)));
  int daysUntil(AppDate other) => other.calendar.difference(calendar).inDays;
  tz.TZDateTime at(tz.Location zone, [int hour = 0, int minute = 0]) =>
      tz.TZDateTime(zone, year, month, day, hour, minute);
  @override
  int compareTo(AppDate other) => calendar.compareTo(other.calendar);
  @override
  String toString() =>
      '${year.toString().padLeft(4, '0')}-${month.toString().padLeft(2, '0')}-${day.toString().padLeft(2, '0')}';
}

class User {
  final String id, name, email, phone, role;
  User.fromJson(Json j)
    : id = text(j, 'id'),
      name = text(j, 'name'),
      email = text(j, 'email'),
      phone = text(j, 'phone'),
      role = text(j, 'role');
  bool get isDoctor => role == 'doctor';
  bool get supported => isDoctor || role == 'customer';
}

class Medicine {
  final String name, strength, dosage, instructions;
  final List<String> times;
  const Medicine({
    required this.name,
    this.strength = '',
    required this.dosage,
    this.instructions = '',
    required this.times,
  });
  factory Medicine.fromJson(Json j) => Medicine(
    name: text(j, 'medicine'),
    strength: text(j, 'strength'),
    dosage: text(j, 'dosage'),
    instructions: text(j, 'instructions'),
    times: (j['times'] as List)
        .map((t) => t.toString().substring(0, 5))
        .toList(),
  );
  Json toJson() => {
    'medicine': name.trim(),
    'strength': strength,
    'dosage': dosage.trim(),
    'instructions': instructions,
    'times': times,
  };
  String get signature => '$name|$strength|$dosage|$instructions';
}

class Prescription {
  final String id, doctor, instructions;
  final AppDate start, end;
  final AppDate? followUp;
  final List<Medicine> medicines;
  Prescription.fromJson(Json j)
    : id = text(j, 'id'),
      doctor = text(j, 'doctor_name'),
      instructions = text(j, 'instructions'),
      start = AppDate.parse(j['start_date']),
      end = AppDate.parse(j['end_date']),
      followUp = j['follow_up_date'] == null
          ? null
          : AppDate.parse(j['follow_up_date']),
      medicines = (j['medicines'] as List)
          .map((m) => Medicine.fromJson(m))
          .toList();
  int get duration => start.daysUntil(end) + 1;
  String status(AppDate today) => today.compareTo(start) < 0
      ? 'Upcoming'
      : today.compareTo(end) > 0
      ? 'Completed'
      : 'Active';
}

class DoseRecord {
  final String id, status;
  final DateTime scheduledAt;
  final DateTime? takenAt;
  final Medicine medicine;
  DoseRecord.fromJson(Json j)
    : id = text(j, 'id'),
      status = text(j, 'status'),
      scheduledAt = DateTime.parse(j['scheduled_at']),
      takenAt = j['taken_at'] == null ? null : DateTime.parse(j['taken_at']),
      medicine = Medicine.fromJson({...j, 'times': <String>[]});
  DoseRecord({
    required this.id,
    required this.status,
    required this.scheduledAt,
    required this.takenAt,
    required this.medicine,
  });
  DoseRecord marked(Json j) => DoseRecord(
    id: id,
    status: j['status'],
    scheduledAt: scheduledAt,
    takenAt: DateTime.parse(j['taken_at']),
    medicine: medicine,
  );
}

class Patient {
  final String id, name, email, phone;
  final int treatments;
  final DateTime? lastTreated;
  Patient.fromJson(Json j)
    : id = text(j, 'id'),
      name = text(j, 'full_name'),
      email = text(j, 'email'),
      phone = text(j, 'phone'),
      treatments = count(j['treatments']),
      lastTreated = j['last_treated'] == null
          ? null
          : DateTime.parse(j['last_treated']);
}

class Appointment {
  final String id, patientId, patientName, reason, status;
  final int? queue;
  final DateTime scheduledAt;
  Appointment.fromJson(Json j)
    : id = text(j, 'id'),
      patientId = text(j, 'patient_id'),
      patientName = text(j, 'patient_name'),
      reason = text(j, 'reason'),
      status = text(j, 'status'),
      queue = j['queue_number'] == null ? null : count(j['queue_number']),
      scheduledAt = DateTime.parse(j['scheduled_at']);
}

class FollowUp {
  final String id, patientName, instructions;
  final AppDate date;
  FollowUp.fromJson(Json j)
    : id = text(j, 'id'),
      patientName = text(j, 'patient_name'),
      instructions = text(j, 'instructions'),
      date = AppDate.parse(j['visit_date']);
}

class AppNotification {
  final String id, title, message, date;
  AppNotification.fromJson(Json j)
    : id = text(j, 'id'),
      title = text(j, 'title'),
      message = text(j, 'message'),
      date = text(j, 'date');
}

class DoctorStatistics {
  final int prescriptions, patients, waiting, active, followUps;
  DoctorStatistics.fromJson(Json j)
    : prescriptions = count(j['prescriptions']),
      patients = count(j['patients']),
      waiting = count(j['waiting']),
      active = count(j['active']),
      followUps = count(j['follow_ups']);
}
