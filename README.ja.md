# Thor デュアルスクリーン APK

このリポジトリは AYN Thor 用のデュアルスクリーン Android APK だけを管理します。上画面にはワークスペースと会話を表示し、下画面には入力、プロジェクト、状態、使用量、その他、フォーカス、音声入力を表示します。

## ビルド

Windows PowerShell 7 で実行します。

```powershell
. .\scripts\thor\env.ps1
.\scripts\thor\build-poc.ps1
```

日常の差分ビルドには次を使います。

```powershell
.\scripts\thor\build-fast.ps1
```

ビルドは `EXPO_PUBLIC_THOR_DUAL=1`、`APP_VARIANT=development`、パッケージ名 `sh.paseo.debug` を固定で使用します。APK は `artifacts\paseo-dogfood-arm64.apk` に出力されます。詳細は [`docs/thor/BUILD.md`](docs/thor/BUILD.md) を参照してください。

## インストール

```powershell
. .\scripts\thor\env.ps1
.\scripts\thor\adb.ps1 devices
.\scripts\thor\adb.ps1 install -r artifacts\paseo-dogfood-arm64.apk
.\scripts\thor\adb.ps1 shell am start -n sh.paseo.debug/.MainActivity
```

インストール後、パッケージ名、APK の SHA-256、上下画面、変更した機能を確認してください。

## 音声入力

アプリ内の音声入力は Ling のみを使用します。端末で録音した音声を WAV/AAC の分割データとして送信し、SSE で partial 結果と最終結果を受け取ります。Ling API key は `設定 → 主機 → <主機> → 音声` で保存または削除できます。端末の WeChat 入力法とシステム音声入力も利用できます。

## ドキュメント

- [`AGENTS.md`](AGENTS.md)：エージェントの作業規則と受け入れ条件。
- [`CLAUDE.md`](CLAUDE.md)：Thor APK の作業範囲。
- [`docs/thor/BUILD.md`](docs/thor/BUILD.md)：ビルド、インストール、実機確認。
- [`scripts/thor/`](scripts/thor/)：環境、ビルド、ADB、smoke スクリプト。
