import 'package:flutter_test/flutter_test.dart';
import 'package:mediguard/core/models.dart';
import 'package:mediguard/features/auth/session.dart';
import 'package:mediguard/features/prescriptions/prescription_draft.dart';
import 'package:mediguard/features/reminders/reminders.dart';
import 'package:timezone/timezone.dart' as tz;

const patientId = '12345678-1234-1234-1234-123456789012';
Json medicineJson({List<String> times = const ['08:00:00', '20:00:00']}) => {
  'medicine': 'Test medicine',
  'strength': '10 mg',
  'dosage': '1 tablet',
  'instructions': 'After food',
  'times': times,
};
Prescription prescription({
  String id = 'rx',
  String start = '2026-11-29',
  String end = '2026-12-05',
  String? followUp,
  List<Json>? medicines,
}) => Prescription.fromJson({
  'id': id,
  'doctor_name': 'Test doctor',
  'start_date': start,
  'end_date': end,
  'instructions': 'Test instructions',
  'follow_up_date': followUp,
  'medicines': medicines ?? [medicineJson()],
});
DoseRecord dose({
  String status = 'pending',
  String at = '2026-11-29T02:30:00Z',
}) => DoseRecord.fromJson({
  ...medicineJson(),
  'id': 'server-dose-id',
  'status': status,
  'scheduled_at': at,
  'taken_at': status == 'taken' ? '2026-11-29T02:31:00Z' : null,
});
void main() {
  setUpAll(AppClock.initialize);
  test('Snake-case API parsing, TIME seconds and PostgreSQL string counts', () {
    final p = prescription();
    expect(p.medicines.single.times, ['08:00', '20:00']);
    expect(p.duration, 7);
    expect(p.followUp, isNull);
    final s = DoctorStatistics.fromJson({
      'prescriptions': '12',
      'patients': 3,
      'waiting': '0',
      'active': '4',
      'follow_ups': '2',
    });
    expect(
      [s.prescriptions, s.patients, s.waiting, s.active, s.followUps],
      [12, 3, 0, 4, 2],
    );
    expect(
      Patient.fromJson({
        'id': patientId,
        'full_name': 'Patient',
        'treatments': '2',
      }).treatments,
      2,
    );
    expect(
      Appointment.fromJson({
        'id': 'a',
        'patient_id': patientId,
        'patient_name': 'Patient',
        'scheduled_at': '2026-11-29T02:30:00Z',
        'status': 'queued',
        'queue_number': 1,
      }).queue,
      1,
    );
    expect(
      FollowUp.fromJson({
        'id': 'f',
        'patient_name': 'Patient',
        'visit_date': '2026-12-01',
      }).date.toString(),
      '2026-12-01',
    );
    expect(
      AppNotification.fromJson({
        'id': 'n',
        'title': 'Review',
        'date': '2026-12-01',
        'message': 'Book',
      }).message,
      'Book',
    );
  });
  test('Date-only parsing and inclusive treatment status', () {
    final p = prescription(start: '2026-11-29', end: '2026-11-29');
    expect(p.duration, 1);
    expect(p.status(AppDate.parse('2026-11-28')), 'Upcoming');
    expect(p.status(AppDate.parse('2026-11-29')), 'Active');
    expect(p.status(AppDate.parse('2026-11-30')), 'Completed');
    expect(AppDate.parse('2028-02-28').add(1).toString(), '2028-02-29');
  });
  test('Role guards reject cross-role routes and require restored session', () {
    final patient = User.fromJson({'role': 'customer'}),
        doctor = User.fromJson({'role': 'doctor'});
    expect(roleRedirect(null, false, '/patient/today'), '/login');
    expect(roleRedirect(patient, true, '/patient/today'), '/loading');
    expect(
      roleRedirect(patient, false, '/doctor/prescribe'),
      '/patient/treatments',
    );
    expect(roleRedirect(doctor, false, '/patient/history'), '/doctor/queue');
    expect(roleRedirect(doctor, false, '/doctor/queue'), isNull);
  });
  PrescriptionDraft draft({
    int days = 1,
    int? interval,
    List<Medicine>? items,
  }) => PrescriptionDraft(
    patientId: patientId,
    start: AppDate(2026, 1, 1),
    end: AppDate(2026, 1, 1).add(days - 1),
    interval: interval,
    items: items ?? [Medicine.fromJson(medicineJson())],
  );
  test('Prescription validation enforces duration and interval boundaries', () {
    expect(draft(days: 1).validate(), isNull);
    expect(draft(days: 366, interval: 365).validate(), isNull);
    expect(draft(days: 367).validate(), isNotNull);
    expect(draft(days: 0).validate(), isNotNull);
    expect(draft(interval: 0).validate(), isNotNull);
    expect(draft(interval: 366).validate(), isNotNull);
    expect(draft(interval: 7).toJson()['visitIntervalDays'], 7);
  });
  test(
    'Prescription validation rejects missing, duplicate and malformed times',
    () {
      for (final times in [
        <String>[],
        ['08:00', '08:00'],
        ['24:00'],
        ['8:00'],
      ]) {
        expect(
          draft(
            items: [Medicine(name: 'Test', dosage: '1', times: times)],
          ).validate(),
          isNotNull,
        );
      }
      expect(draft(items: []).validate(), isNotNull);
      expect(
        draft(
          items: List.filled(31, Medicine.fromJson(medicineJson())),
        ).validate(),
        isNotNull,
      );
      expect(
        draft(
          items: [
            const Medicine(name: ' ', dosage: '1', times: ['08:00']),
          ],
        ).validate(),
        isNotNull,
      );
    },
  );
  test(
    'Reminder boundaries use Asia/Kolkata and inclusive prescription end',
    () {
      final now = tz.TZDateTime(AppClock.zone, 2026, 11, 29, 7);
      final plans = ReminderPlanner().plan(
        'a',
        [prescription(end: '2026-11-29')],
        [],
        now,
      );
      expect(plans.length, 2);
      expect(plans.first.at.toUtc(), DateTime.utc(2026, 11, 29, 2, 30));
      expect(
        ReminderPlanner().plan(
          'a',
          [prescription(end: '2026-11-29')],
          [],
          tz.TZDateTime(AppClock.zone, 2026, 11, 30),
        ),
        isEmpty,
      );
      expect(
        ReminderPlanner()
            .plan('a', [prescription(end: '2026-11-29')], [], plans.first.at)
            .length,
        1,
      );
    },
  );
  test(
    'Reminder IDs stable, account-specific, and duplicate times deduplicated',
    () {
      final now = tz.TZDateTime(AppClock.zone, 2026, 11, 29, 7);
      final p = prescription(
        medicines: [
          medicineJson(times: ['08:00', '08:00']),
        ],
      );
      final planner = ReminderPlanner();
      final a = planner.plan('a', [p], [], now),
          again = planner.plan('a', [p], [], now),
          b = planner.plan('b', [p], [], now);
      expect(a.length, 7);
      expect(a.map((r) => r.id), again.map((r) => r.id));
      expect(a.first.id, isNot(b.first.id));
      expect(a.map((r) => r.id).toSet().length, a.length);
    },
  );
  test(
    'Confirmed unique dose cancels matching future reminder; ambiguity is retained',
    () {
      final now = tz.TZDateTime(AppClock.zone, 2026, 11, 29, 7);
      final planner = ReminderPlanner();
      expect(
        planner
            .plan(
              'a',
              [prescription(end: '2026-11-29')],
              [dose(status: 'taken')],
              now,
            )
            .length,
        1,
      );
      final ambiguous = prescription(
        end: '2026-11-29',
        medicines: [medicineJson(), medicineJson()],
      );
      expect(
        planner
            .plan('a', [ambiguous], [dose(status: 'taken'), dose()], now)
            .length,
        4,
      );
    },
  );
  test('Follow-ups at 09:00 three and one days before; bounded to 60', () {
    final now = tz.TZDateTime(AppClock.zone, 2026, 11, 29, 7);
    final planner = ReminderPlanner();
    final follow = planner.plan(
      'a',
      [
        prescription(
          end: '2026-11-28',
          start: '2026-11-28',
          followUp: '2026-12-02',
        ),
      ],
      [],
      now,
    );
    expect(follow.map((r) => '${AppDate.of(r.at)} ${r.at.hour}'), [
      '2026-11-29 9',
      '2026-12-01 9',
    ]);
    final times = List.generate(
      24,
      (i) => '${i.toString().padLeft(2, '0')}:00',
    );
    expect(
      planner
          .plan(
            'a',
            [
              prescription(medicines: [medicineJson(times: times)]),
            ],
            [],
            now,
          )
          .length,
      60,
    );
  });
}
