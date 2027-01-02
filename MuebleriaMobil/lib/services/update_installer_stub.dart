import 'package:url_launcher/url_launcher.dart';

typedef ProgressCallback = void Function(int receivedBytes, int totalBytes);

Future<String> downloadAndInstallApk({
  required String downloadUrl,
  required String fileName,
  required String fallbackPageUrl,
  ProgressCallback? onProgress,
}) async {
  final target = downloadUrl.isNotEmpty ? downloadUrl : fallbackPageUrl;
  final uri = Uri.parse(target);
  await launchUrl(uri, mode: LaunchMode.externalApplication);
  return 'opened_browser';
}

Future<String?> retryInstallApk(String fileName) async => null;
