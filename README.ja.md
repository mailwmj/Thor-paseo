<div align="center">

<img src="docs/thor/assets/brand-mark.svg" width="84" height="84" alt="Thor Paseo アイコン">

<h1 align="center">Thor Paseo</h1>

<p>
  <strong>AI コーディングエージェントを、その手に。</strong><br>
  <strong>AYN Thor</strong> 向けネイティブ・デュアルスクリーン AI 開発コンソール —— 上画面で読み、下画面で操作し、物理ボタンだけで完結。
</p>

<p>
  <a href="README.md">English</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <strong>日本語</strong> ·
  <a href="README.ko.md">한국어</a>
</p>

<p>
  <a href="packages/app/thor-release.json"><img src="https://img.shields.io/badge/version-v0.4.1-20744A?style=flat-square" alt="Version v0.4.1"></a>
  <a href="docs/thor/SPEC.md"><img src="https://img.shields.io/badge/device-AYN%20Thor%20%C2%B7%20Android%2013-1f2937?style=flat-square&logo=android&logoColor=3DDC84" alt="AYN Thor Android 13"></a>
  <a href="#デュアルスクリーン設計"><img src="https://img.shields.io/badge/display-Native%20Dual--Screen-20744A?style=flat-square" alt="Native Dual-Screen"></a>
  <a href="https://github.com/getpaseo/paseo"><img src="https://img.shields.io/badge/based%20on-Paseo-18181b?style=flat-square" alt="Based on Paseo"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-2563eb?style=flat-square" alt="Apache 2.0 License"></a>
</p>

<br>

<img src="docs/thor/assets/hero-showcase.jpg" width="100%" alt="AYN Thor 上で動作する Thor Paseo のデュアルスクリーン画面">

</div>

---

> [!NOTE]
> **非公式コミュニティフォーク**：Thor Paseo はオープンソースの [Paseo](https://github.com/getpaseo/paseo)（Apache 2.0）をベースにした **AYN Thor** 専用の非公式デュアルスクリーン Android クライアントです。エージェントは常にあなたの PC 上で動作し、ソースコードが外部へ出ることはありません。

## デスクを離れても、開発は止まらない

AI コーディングエージェントへの指示は、**選ぶ・読む・承認する・伝える**の 4 ステップです。ノート PC は重く、スマートフォンではソフトウェアキーボードが会話や差分表示の半分を隠してしまいます。

- **上画面で読み、下画面で操作**：6 インチ 1080p の上画面に会話・Diff・ターミナル・開発プレビューを広く表示し、3.92 インチの下画面に通知キュー・承認カード・入力欄を集約。
- **画面に触れず 1 ターン完結**：`L1`/`R1` で待機中のエージェントへ移動、左スティックで Diff をスクロール、`A`/`B` で承認・拒否、`Y` 長押しで次の指示を音声入力。
- **バックグラウンド常駐とローカル通知**：フォアグラウンドサービスが PC との接続を維持し、完了・承認待ち・エラーをローカル通知でお知らせ。承認カードは上画面を邪魔せず下画面に即表示。
- **ポケット開発ツール一式**：2×6 ターミナルキーバー＋`L3` ターミナル直通モード、Git コミット確認、ファイル一覧、使用量、LAN / Tailscale ブラウザプレビューを搭載。

<p align="center">
  <img src="docs/thor/assets/away-from-desk.jpg" width="100%" alt="デスクを離れて AYN Thor でエージェントの承認操作を行う様子">
</p>

---

## デュアルスクリーン設計

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/thor/assets/dual-screen-en-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/thor/assets/dual-screen-en-light.svg">
    <img src="docs/thor/assets/dual-screen-en-light.svg" width="100%" alt="スマートフォン単画面と AYN Thor デュアルスクリーンの比較">
  </picture>
</p>

## 仕組みとアーキテクチャ

Claude Code、Codex、GitHub Copilot、OpenCode、Pi、Antigravity、Muse Code などのエージェントは、PC 上の [Paseo](https://paseo.sh) デーモンで動作します。AYN Thor 側は単一の `ReactHost` 上に `MainActivity`（上画面）と `Presentation`（下画面）の 2 つの `ReactSurface` を構成し、状態とドラフトをリアルタイム共有します。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/thor/assets/architecture-en-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/thor/assets/architecture-en-light.svg">
    <img src="docs/thor/assets/architecture-en-light.svg" width="100%" alt="Thor Paseo の 4 ステップワークフローとアーキテクチャ図">
  </picture>
</p>

## 物理ボタン・デュアルスティック操作

AYN Thor 本体の任天堂配列（上 **X**・左 **Y**・右 **A**・下 **B**）に準拠し、**設定 → ゲームパッド**（デュアル画面時のみ）で `A`/`B` 入れ替えや 11 個のアクション再割り当てに対応しています。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/thor/assets/controls-en-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/thor/assets/controls-en-light.svg">
    <img src="docs/thor/assets/controls-en-light.svg" width="100%" alt="AYN Thor 物理キー・デュアルスティック操作マップ">
  </picture>
</p>

## 音声入力（`Y` 長押し）

- **`Y` 長押し（またはマイクボタン）** でローカル録音し、WAV/AAC 分割送信と SSE ストリーミングにより話しながらテキスト化します。
- 認識結果は入力欄のカーソル位置へ挿入され、**自動送信されない**ため内容を確認してから送信できます。
- Ling API キーは **設定 → ホスト → `<ホスト>` → 音声** で保存・削除できます（`AndroidKeyStore` AES-GCM 暗号化）。端末 IME 付属の音声入力もそのまま利用可能です。

## ビルドとインストール（Windows PowerShell）

ビルドは Windows PowerShell 7（または 5.1）で実行します。すべてのビルドスクリプトは `EXPO_PUBLIC_THOR_DUAL=1` を固定で使用します（動作確認済み環境：AYN Thor ファームウェア `V02.09.001` / Android 13）。

```powershell
# ツールチェーン読み込み & 初回フルビルド（開発版: sh.paseo.debug）
. .\scripts\thor\env.ps1
.\scripts\thor\build-poc.ps1

# 日常の差分ビルド（-Full でクリーン再生成）
.\scripts\thor\build-fast.ps1

# AYN Thor へインストール & SHA-256 検証
.\scripts\thor\adb.ps1 install -r artifacts\paseo-dogfood-arm64.apk
.\scripts\thor\adb.ps1 shell am start -n sh.paseo.debug/.MainActivity
.\scripts\thor\smoke.ps1 apk-sha -Apk artifacts\paseo-dogfood-arm64.apk
```

署名済みリリース版（`sh.paseo.thor`、v0.4.1、`.\scripts\thor\build-release.ps1`）および実機検証手順の詳細は [`docs/thor/BUILD.md`](docs/thor/BUILD.md) をご覧ください。

## ドキュメント

- [`docs/thor/README.md`](docs/thor/README.md)：ドキュメント一覧とコードマップ
- [`docs/thor/SPEC.md`](docs/thor/SPEC.md)：製品仕様（デュアル画面・キー配列・音声・通知）
- [`docs/thor/DESIGN.md`](docs/thor/DESIGN.md)：下画面デザインガイドライン
- [`docs/thor/BUILD.md`](docs/thor/BUILD.md)：ビルド・インストール・検証ガイド
- [`CONTRIBUTING.md`](CONTRIBUTING.md)：コントリビューションガイド

---

本プロジェクトは [Paseo](https://github.com/getpaseo/paseo)（Apache License 2.0）に基づく非公式フォークであり、AYN および Paseo チームとは関係ありません。「AYN」「Thor」「Paseo」は各所有者の商標です。
