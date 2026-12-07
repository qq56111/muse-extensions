# muse-extensions

Museのカスタムスキルとカスタムコネクタ（ドキュメントとヘルパースクリプト）。

- `custom-skills/` — 限定導入・自作スキルの SKILL.md と参照資料
- `custom-connectors/` — 自作コネクタの CONNECTOR.md / connector.yaml / bin ヘルパー

外部サービスの本体コード（amazon_bypass、furima のサーバー実体）は含まない（各 CONNECTOR.md のみ）。資格情報の実値は含まない（Secure Vault 管理）。

ローカルの正本は `~/workspace/custom-skills/` と `~/workspace/custom-connectors/`。このリポジトリはバージョン履歴とバックアップ用で、同期元は `~/workspace/github-staging/muse-extensions/`。
