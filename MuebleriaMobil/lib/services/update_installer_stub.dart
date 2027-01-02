typedef ProgressCallback = void Function(int receivedBytes, int totalBytes);

class CancelToken {
  bool cancelled = false;
  void Function()? onCancel;
  void cancel() {
    cancelled = true;
    onCancel?.call();
  }
}

Future<String> downloadAndInstallApk({
  required String downloadUrl,
  required String fileName,
  required String fallbackPageUrl,
  ProgressCallback? onProgress,
  CancelToken? cancelToken,
}) async {
  return 'web_unsupported';
}

Future<String?> retryInstallApk(String fileName) async => null;
