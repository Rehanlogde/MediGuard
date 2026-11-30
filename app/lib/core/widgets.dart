import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../features/reminders/reminders.dart';

String timestamp(DateTime date) =>
    DateFormat('d MMM y · HH:mm').format(AppClock.local(date));
String clockTime(DateTime date) =>
    DateFormat('HH:mm').format(AppClock.local(date));
void showMessage(BuildContext context, Object message) => ScaffoldMessenger.of(
  context,
).showSnackBar(SnackBar(content: Text('$message')));

class PageBody extends StatelessWidget {
  final List<Widget> children;
  const PageBody({super.key, required this.children});
  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(20),
    children: [
      Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 760),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: children,
          ),
        ),
      ),
      const SizedBox(height: 24),
    ],
  );
}

class SectionHeading extends StatelessWidget {
  final String title, subtitle;
  const SectionHeading(this.title, this.subtitle, {super.key});
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 24),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: Theme.of(
            context,
          ).textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 8),
        Text(subtitle, style: Theme.of(context).textTheme.bodyLarge),
      ],
    ),
  );
}

class InfoCard extends StatelessWidget {
  final Widget child;
  const InfoCard({super.key, required this.child});
  @override
  Widget build(BuildContext context) => Card(
    margin: const EdgeInsets.only(bottom: 14),
    child: Padding(padding: const EdgeInsets.all(18), child: child),
  );
}

class StatusBadge extends StatelessWidget {
  final String status;
  const StatusBadge(this.status, {super.key});
  @override
  Widget build(BuildContext context) => Chip(
    label: Text(status.replaceAll('_', ' ')),
    backgroundColor: const Color(0xffe5f3eb),
    side: BorderSide.none,
  );
}

class RemoteList<T> extends StatefulWidget {
  final Future<List<T>> Function() load;
  final Widget Function(List<T>) builder;
  final String empty;
  const RemoteList({
    super.key,
    required this.load,
    required this.builder,
    this.empty = 'Nothing here yet.',
  });
  @override
  State<RemoteList<T>> createState() => RemoteListState<T>();
}

class RemoteListState<T> extends State<RemoteList<T>>
    with WidgetsBindingObserver {
  List<T>? data;
  Object? error;
  bool loading = false;
  int generation = 0;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    refresh();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed &&
        ModalRoute.of(context)?.isCurrent == true) {
      refresh();
    }
  }

  void updateData(List<T> Function(List<T>) update) {
    if (data != null && mounted) setState(() => data = update(data!));
  }

  Future<void> refresh() async {
    final current = ++generation;
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final result = await widget.load();
      if (mounted && current == generation) setState(() => data = result);
    } catch (e) {
      if (mounted && current == generation) setState(() => error = e);
    } finally {
      if (mounted && current == generation) setState(() => loading = false);
    }
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Align(
        alignment: Alignment.centerRight,
        child: TextButton.icon(
          onPressed: loading ? null : refresh,
          icon: const Icon(Icons.refresh),
          label: const Text('Refresh'),
        ),
      ),
      if (loading) const LinearProgressIndicator(),
      if (error != null)
        InfoCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(Icons.cloud_off_outlined),
              const SizedBox(height: 8),
              Text('$error'),
              if (data != null)
                const Text('Previously loaded data may be out of date.'),
              TextButton(onPressed: refresh, child: const Text('Retry')),
            ],
          ),
        ),
      if (data != null && data!.isEmpty)
        InfoCard(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Text(widget.empty),
          ),
        ),
      if (data != null && data!.isNotEmpty) widget.builder(data!),
    ],
  );
}
