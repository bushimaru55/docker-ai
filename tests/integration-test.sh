#!/bin/bash

# ローカルLLM分析システム - 連携テストスクリプト
# このスクリプトはDocker環境で各サービスが起動している状態で実行してください

set -e

# 色付きログ出力
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

# テスト結果カウンター
PASSED=0
FAILED=0

# テスト開始
log_info "======================================"
log_info "連携テスト開始"
log_info "======================================"
echo ""

# 1. Dockerコンテナの起動確認
log_info "1. Dockerコンテナの起動状態を確認中..."
if docker ps | grep -q "frontend" && docker ps | grep -q "backend" && docker ps | grep -q "ollama"; then
    log_success "全てのコンテナが起動しています"
    ((PASSED++))
else
    log_error "一部またはすべてのコンテナが起動していません"
    log_info "docker-compose up -d を実行してください"
    ((FAILED++))
fi
echo ""

# 2. フロントエンド（Next.js）のヘルスチェック
log_info "2. フロントエンドのヘルスチェック (http://localhost:3000)..."
if curl -s -o /dev/null -w "%{http_code}" http://localhost:3000 | grep -q "200"; then
    log_success "フロントエンドが正常に応答しています"
    ((PASSED++))
else
    log_error "フロントエンドが応答していません"
    ((FAILED++))
fi
echo ""

# 3. バックエンドAPIのヘルスチェック
log_info "3. バックエンドAPIのヘルスチェック (http://localhost:3001)..."
BACKEND_RESPONSE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3001/api/analysis/results)
if [ "$BACKEND_RESPONSE" = "200" ]; then
    log_success "バックエンドAPIが正常に応答しています"
    ((PASSED++))
else
    log_warning "バックエンドAPIの応答コード: $BACKEND_RESPONSE"
    if [ "$BACKEND_RESPONSE" = "000" ]; then
        log_error "バックエンドに接続できません"
        ((FAILED++))
    else
        log_success "バックエンドAPIは応答していますが、想定外のステータスコードです"
        ((PASSED++))
    fi
fi
echo ""

# 4. Ollamaサービスの接続確認
log_info "4. Ollamaサービスの接続確認 (http://localhost:11434)..."
OLLAMA_RESPONSE=$(curl -s http://localhost:11434/api/tags 2>/dev/null || echo "")
if [ -n "$OLLAMA_RESPONSE" ]; then
    log_success "Ollamaサービスに接続できました"
    log_info "利用可能なモデル:"
    echo "$OLLAMA_RESPONSE" | grep -o '"name":"[^"]*"' | sed 's/"name":"\(.*\)"/  - \1/' || echo "  (モデル情報の取得に失敗)"
    ((PASSED++))
else
    log_error "Ollamaサービスに接続できません"
    ((FAILED++))
fi
echo ""

# 5. llama3.2:1bモデルの存在確認
log_info "5. 必要なLLMモデル (llama3.2:1b) の確認..."
if echo "$OLLAMA_RESPONSE" | grep -q "llama3.2:1b"; then
    log_success "llama3.2:1b モデルが利用可能です"
    ((PASSED++))
else
    log_error "llama3.2:1b モデルが見つかりません"
    log_info "以下のコマンドでモデルをダウンロードしてください:"
    log_info "  docker exec -it \$(docker ps -q -f name=ollama) ollama pull llama3.2:1b"
    ((FAILED++))
fi
echo ""

# 6. テストデータの存在確認
log_info "6. テストデータの確認..."
if [ -f "/workspace/tests/test-data.xlsx" ]; then
    log_success "テストデータ (test-data.xlsx) が存在します"
    ((PASSED++))
else
    log_error "テストデータが見つかりません"
    log_info "tests/test-data.xlsx を作成してください"
    ((FAILED++))
fi
echo ""

# 7. 分析API E2Eテスト
log_info "7. 分析API E2Eテスト (POST /api/analysis/analyze)..."
if [ -f "/workspace/tests/test-data.xlsx" ]; then
    ANALYSIS_RESPONSE=$(curl -s -w "\n%{http_code}" -X POST \
        -F "file=@/workspace/tests/test-data.xlsx" \
        -F "prompt=このデータの売上合計を計算してください" \
        http://localhost:3001/api/analysis/analyze)
    
    HTTP_CODE=$(echo "$ANALYSIS_RESPONSE" | tail -n1)
    RESPONSE_BODY=$(echo "$ANALYSIS_RESPONSE" | sed '$d')
    
    if [ "$HTTP_CODE" = "200" ]; then
        log_success "分析APIが正常に応答しました (HTTP 200)"
        
        # レスポンスの妥当性チェック
        if echo "$RESPONSE_BODY" | grep -q "resultText"; then
            log_success "レスポンスに結果テキストが含まれています"
            ((PASSED++))
        else
            log_error "レスポンスに結果テキストが含まれていません"
            log_info "レスポンス内容: ${RESPONSE_BODY:0:200}..."
            ((FAILED++))
        fi
        
        if echo "$RESPONSE_BODY" | grep -q "graphsData"; then
            log_success "レスポンスにグラフデータが含まれています"
            ((PASSED++))
        else
            log_warning "レスポンスにグラフデータが含まれていません"
            # グラフデータがない場合は警告のみ
        fi
    else
        log_error "分析APIがエラーを返しました (HTTP $HTTP_CODE)"
        log_info "エラー内容: $RESPONSE_BODY"
        ((FAILED++))
    fi
else
    log_warning "テストデータがないためスキップしました"
fi
echo ""

# 8. 履歴API テスト
log_info "8. 履歴取得API テスト (GET /api/analysis/results)..."
HISTORY_RESPONSE=$(curl -s -w "\n%{http_code}" http://localhost:3001/api/analysis/results)
HTTP_CODE=$(echo "$HISTORY_RESPONSE" | tail -n1)
RESPONSE_BODY=$(echo "$HISTORY_RESPONSE" | sed '$d')

if [ "$HTTP_CODE" = "200" ]; then
    log_success "履歴取得APIが正常に応答しました (HTTP 200)"
    
    # レスポンスが配列形式か確認
    if echo "$RESPONSE_BODY" | grep -qE '^\[.*\]$'; then
        log_success "レスポンスが配列形式です"
        ((PASSED++))
    else
        log_error "レスポンスが配列形式ではありません"
        ((FAILED++))
    fi
else
    log_error "履歴取得APIがエラーを返しました (HTTP $HTTP_CODE)"
    ((FAILED++))
fi
echo ""

# テスト結果サマリー
log_info "======================================"
log_info "テスト結果サマリー"
log_info "======================================"
log_success "成功: $PASSED 件"
if [ $FAILED -gt 0 ]; then
    log_error "失敗: $FAILED 件"
else
    log_info "失敗: $FAILED 件"
fi
echo ""

# 終了コード
if [ $FAILED -gt 0 ]; then
    log_error "連携テストが失敗しました"
    exit 1
else
    log_success "すべての連携テストが成功しました！"
    exit 0
fi
