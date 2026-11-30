import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mediguard/core/api.dart';
import 'package:mediguard/features/auth/session.dart';
import 'package:mediguard/features/reminders/reminders.dart';
import 'domain_test.dart' as fixtures;

class FakeAdapter implements HttpClientAdapter {
  final FutureOr<ResponseBody> Function(RequestOptions) handler;
  FakeAdapter(this.handler);
  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async => handler(options);
  @override
  void close({bool force = false}) {}
}

ResponseBody reply(Object data, [int code = 200]) => ResponseBody.fromString(
  jsonEncode(data),
  code,
  headers: {
    Headers.contentTypeHeader: [Headers.jsonContentType],
  },
);
ApiClient client(FutureOr<ResponseBody> Function(RequestOptions) handler) =>
    ApiClient(
      transport: Dio(BaseOptions(baseUrl: 'https://test.invalid/api'))
        ..httpClientAdapter = FakeAdapter(handler),
    );

class MemoryTokens implements TokenStore {
  String? token;
  @override
  Future<String?> read() async => token;
  @override
  Future<void> write(String value) async {
    token = value;
  }

  @override
  Future<void> clear() async {
    token = null;
  }
}

class MemoryReminders implements ReminderGateway {
  final Map<int, Reminder> pending = {};
  int clears = 0;
  @override
  Future<void> cancelAll() async {
    clears++;
    pending.clear();
  }

  @override
  Future<void> schedule(Reminder reminder) async {
    pending[reminder.id] = reminder;
  }
}

void main() {
  setUpAll(AppClock.initialize);
  test(
    'Dose marking uses PATCH without body and merges partial success',
    () async {
      final api = client((request) {
        expect(request.method, 'PATCH');
        expect(request.path, '/doses/server-dose-id/taken');
        expect(request.data, isNull);
        expect(request.headers['Authorization'], 'Bearer test-token');
        return reply({
          'id': 'server-dose-id',
          'status': 'taken',
          'taken_at': '2026-11-29T02:31:00Z',
        });
      })..token = 'test-token';
      final original = fixtures.dose();
      final updated = await MediGuardRepository(api).markTaken(original);
      expect(original.status, 'pending');
      expect(updated.status, 'taken');
      expect(updated.medicine.name, original.medicine.name);
      expect(updated.scheduledAt, original.scheduledAt);
    },
  );
  test(
    'Dose failure leaves data unchanged and duplicate in-flight marking is blocked',
    () async {
      final response = Completer<ResponseBody>();
      var requests = 0;
      final repo = MediGuardRepository(
        client((_) {
          requests++;
          return response.future;
        }),
      );
      final dose = fixtures.dose();
      final pending = repo.markTaken(dose);
      await expectLater(repo.markTaken(dose), throwsA(isA<ApiFailure>()));
      response.complete(reply({'error': 'Database unavailable'}, 503));
      await expectLater(
        pending,
        throwsA(isA<ApiFailure>().having((e) => e.status, 'status', 503)),
      );
      expect(dose.status, 'pending');
      expect(dose.takenAt, isNull);
      expect(requests, 1);
    },
  );
  test(
    '401 clears secure session, user and reminders; redirects to login',
    () async {
      final api = client((_) => reply({'error': 'Please sign in again'}, 401));
      final tokens = MemoryTokens()..token = 'expired';
      final gateway = MemoryReminders();
      final session = SessionController(api, tokens, ReminderService(gateway));
      await session.restore();
      expect(tokens.token, isNull);
      expect(api.token, isNull);
      expect(session.user, isNull);
      expect(gateway.clears, 1);
      expect(session.restoring, false);
      expect(
        roleRedirect(session.user, session.restoring, '/doctor/queue'),
        '/login',
      );
      session.dispose();
    },
  );
  test('Login sends customer mapping and routes by server role', () async {
    final api = client((request) {
      expect(request.data['role'], 'customer');
      return reply({
        'token': 'token',
        'user': {
          'id': 'u',
          'name': 'Doctor',
          'role': 'doctor',
          'email': 'test@example.invalid',
        },
      });
    });
    final tokens = MemoryTokens();
    final session = SessionController(
      api,
      tokens,
      ReminderService(MemoryReminders()),
    );
    await session.login(' user ', 'password', 'customer');
    expect(session.user!.isDoctor, true);
    expect(tokens.token, 'token');
    await session.logout();
    expect(tokens.token, isNull);
    session.dispose();
  });
  test(
    'Offline restoration retains token for explicit retry without exposing data',
    () async {
      final api = client(
        (request) => throw DioException(
          requestOptions: request,
          type: DioExceptionType.connectionError,
        ),
      );
      final tokens = MemoryTokens()..token = 'saved';
      final session = SessionController(
        api,
        tokens,
        ReminderService(MemoryReminders()),
      );
      await session.restore();
      expect(tokens.token, 'saved');
      expect(session.user, isNull);
      expect(session.message, contains('Cannot reach'));
      session.dispose();
    },
  );
  test(
    'Account cleanup invalidates queued reconcile and removes all notifications',
    () async {
      final gateway = MemoryReminders();
      final service = ReminderService(gateway);
      service.activate('a');
      final pending = service.reconcile('a', [fixtures.prescription()], []);
      final clear = service.clear();
      await Future.wait([pending, clear]);
      expect(gateway.pending, isEmpty);
      service.activate('b');
      await service.reconcile('a', [fixtures.prescription()], []);
      expect(gateway.pending, isEmpty);
    },
  );
  test(
    'API returns readable errors and never automatically retries mutations',
    () async {
      for (final status in [400, 403, 404, 409, 503]) {
        var calls = 0;
        final api = client((_) {
          calls++;
          return reply({'error': 'Server explanation'}, status);
        });
        await expectLater(
          api.request('/prescriptions', method: 'POST', body: {}),
          throwsA(
            isA<ApiFailure>().having(
              (e) => e.message,
              'message',
              'Server explanation',
            ),
          ),
        );
        expect(calls, 1);
      }
    },
  );
}
