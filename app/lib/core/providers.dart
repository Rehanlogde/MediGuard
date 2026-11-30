import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'api.dart';
import '../features/auth/session.dart';
import '../features/reminders/reminders.dart';

final apiProvider = Provider((ref) => ApiClient());
final gatewayProvider = Provider<LocalReminderGateway>(
  (ref) =>
      throw UnimplementedError('Initialize platform gateway before runApp'),
);
final reminderProvider = Provider(
  (ref) => ReminderService(ref.watch(gatewayProvider)),
);
final sessionProvider = ChangeNotifierProvider(
  (ref) => SessionController(
    ref.watch(apiProvider),
    SecureTokenStore(),
    ref.watch(reminderProvider),
  ),
);
final repositoryProvider = Provider(
  (ref) => MediGuardRepository(ref.watch(apiProvider)),
);
