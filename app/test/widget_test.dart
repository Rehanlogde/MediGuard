import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mediguard/core/providers.dart';
import 'package:mediguard/core/widgets.dart';
import 'package:mediguard/features/auth/login_screen.dart';
import 'package:mediguard/features/auth/session.dart';
import 'package:mediguard/features/patient/patient_screens.dart';
import 'package:mediguard/features/reminders/reminders.dart';
import 'api_session_test.dart' as fakes;
import 'domain_test.dart' as fixtures;

void main() {
  setUpAll(AppClock.initialize);
  testWidgets('Small-phone login validates fields without overflow', (
    tester,
  ) async {
    tester.view.reset();
    tester.view.physicalSize = const Size(320, 700);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final session = SessionController(
      fakes.client((_) => fakes.reply({})),
      fakes.MemoryTokens(),
      ReminderService(fakes.MemoryReminders()),
    )..restoring = false;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [sessionProvider.overrideWith((ref) => session)],
        child: const MaterialApp(home: LoginScreen()),
      ),
    );
    await tester.ensureVisible(find.text('Sign in'));
    await tester.tap(find.text('Sign in'));
    await tester.pumpAndSettle();
    expect(find.text('Enter your username or email'), findsOneWidget);
    expect(find.text('Enter your password'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
  testWidgets('Treatment details fit narrow screen with enlarged text', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        home: MediaQuery(
          data: const MediaQueryData(textScaler: TextScaler.linear(1.4)),
          child: Scaffold(
            body: PageBody(children: [TreatmentCard(fixtures.prescription())]),
          ),
        ),
      ),
    );
    await tester.tap(find.text('View medicines & instructions'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Test medicine'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
  testWidgets('Failed refresh labels old data and retry recovers', (
    tester,
  ) async {
    var attempt = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: PageBody(
            children: [
              RemoteList<String>(
                load: () async {
                  attempt++;
                  if (attempt == 2) throw Exception('Offline');
                  return ['Record $attempt'];
                },
                builder: (data) => Text(data.single),
              ),
            ],
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Record 1'), findsOneWidget);
    await tester.tap(find.text('Refresh'));
    await tester.pumpAndSettle();
    expect(
      find.text('Previously loaded data may be out of date.'),
      findsOneWidget,
    );
    expect(find.text('Record 1'), findsOneWidget);
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();
    expect(find.text('Record 3'), findsOneWidget);
  });
}
