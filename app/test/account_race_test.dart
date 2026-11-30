import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'api_session_test.dart' as fakes;
import 'package:mediguard/core/api.dart';

void main() {
  test(
    'A previous account response cannot repopulate the new account',
    () async {
      final response = Completer<ResponseBody>();
      final dispatched = Completer<void>();
      final api = fakes.client((options) {
        expect(options.headers['Authorization'], 'Bearer account-a');
        dispatched.complete();
        return response.future;
      })..token = 'account-a';
      final request = api.request('/auth/me');
      await dispatched.future;
      api.token = 'account-b';
      response.complete(fakes.reply({'id': 'a', 'role': 'customer'}));
      await expectLater(
        request,
        throwsA(
          isA<ApiFailure>().having(
            (e) => e.message,
            'message',
            contains('Session changed'),
          ),
        ),
      );
      expect(api.token, 'account-b');
    },
  );
  test(
    'An old unauthorized response does not log out the new account',
    () async {
      final response = Completer<ResponseBody>();
      final dispatched = Completer<void>();
      var logouts = 0;
      final api = fakes.client((_) {
        dispatched.complete();
        return response.future;
      })..token = 'account-a';
      api.onUnauthorized = () async {
        logouts++;
      };
      final request = api.request('/doses/today');
      await dispatched.future;
      api.token = 'account-b';
      response.complete(fakes.reply({'error': 'Expired'}, 401));
      await expectLater(request, throwsA(isA<ApiFailure>()));
      expect(logouts, 0);
      expect(api.token, 'account-b');
    },
  );
}
