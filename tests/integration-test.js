/**
 * ローカルLLM分析システム - 連携テスト (Node.js版)
 * 
 * このスクリプトは各サービス間の連携をテストします
 * 実行前にdocker-compose up -d でサービスを起動してください
 */

const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');

// テスト設定
const config = {
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
  backendUrl: process.env.BACKEND_URL || 'http://localhost:3001',
  ollamaUrl: process.env.OLLAMA_URL || 'http://localhost:11434',
  testDataPath: path.join(__dirname, 'test-data.xlsx'),
  timeout: 120000, // 2分
};

// カラー出力
const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
};

const log = {
  info: (msg) => console.log(`${colors.blue}[INFO]${colors.reset} ${msg}`),
  success: (msg) => console.log(`${colors.green}[SUCCESS]${colors.reset} ${msg}`),
  error: (msg) => console.log(`${colors.red}[ERROR]${colors.reset} ${msg}`),
  warning: (msg) => console.log(`${colors.yellow}[WARNING]${colors.reset} ${msg}`),
};

// テスト結果
const results = {
  passed: 0,
  failed: 0,
  warnings: 0,
};

/**
 * テスト: フロントエンドのヘルスチェック
 */
async function testFrontendHealth() {
  log.info('1. フロントエンドのヘルスチェック...');
  try {
    const response = await axios.get(config.frontendUrl, { timeout: 5000 });
    if (response.status === 200) {
      log.success('フロントエンドが正常に応答しています');
      results.passed++;
      return true;
    }
  } catch (error) {
    log.error(`フロントエンドが応答していません: ${error.message}`);
    results.failed++;
    return false;
  }
}

/**
 * テスト: バックエンドAPIのヘルスチェック
 */
async function testBackendHealth() {
  log.info('2. バックエンドAPIのヘルスチェック...');
  try {
    const response = await axios.get(`${config.backendUrl}/api/analysis/results`, {
      timeout: 5000,
    });
    log.success(`バックエンドAPIが正常に応答しています (HTTP ${response.status})`);
    
    // レスポンスが配列か確認
    if (Array.isArray(response.data)) {
      log.success('レスポンスが配列形式です');
      results.passed++;
    } else {
      log.warning('レスポンスが配列形式ではありません');
      results.warnings++;
    }
    
    return true;
  } catch (error) {
    log.error(`バックエンドAPIが応答していません: ${error.message}`);
    results.failed++;
    return false;
  }
}

/**
 * テスト: Ollamaサービスの接続確認
 */
async function testOllamaHealth() {
  log.info('3. Ollamaサービスの接続確認...');
  try {
    const response = await axios.get(`${config.ollamaUrl}/api/tags`, {
      timeout: 5000,
    });
    log.success('Ollamaサービスに接続できました');
    
    // 利用可能なモデルを表示
    if (response.data && response.data.models) {
      log.info('利用可能なモデル:');
      response.data.models.forEach((model) => {
        log.info(`  - ${model.name}`);
      });
      
      // llama3.2:1bの存在確認
      const hasRequiredModel = response.data.models.some((model) => 
        model.name.includes('llama3.2:1b')
      );
      
      if (hasRequiredModel) {
        log.success('llama3.2:1b モデルが利用可能です');
        results.passed++;
      } else {
        log.error('llama3.2:1b モデルが見つかりません');
        log.info('docker exec -it $(docker ps -q -f name=ollama) ollama pull llama3.2:1b');
        results.failed++;
      }
    }
    
    return true;
  } catch (error) {
    log.error(`Ollamaサービスに接続できません: ${error.message}`);
    results.failed++;
    return false;
  }
}

/**
 * テスト: テストデータの存在確認
 */
async function testDataExists() {
  log.info('4. テストデータの確認...');
  if (fs.existsSync(config.testDataPath)) {
    log.success(`テストデータが存在します: ${config.testDataPath}`);
    const stats = fs.statSync(config.testDataPath);
    log.info(`ファイルサイズ: ${stats.size} bytes`);
    results.passed++;
    return true;
  } else {
    log.error(`テストデータが見つかりません: ${config.testDataPath}`);
    log.info('tests/test-data.xlsx を作成してください');
    results.failed++;
    return false;
  }
}

/**
 * テスト: 分析API E2Eテスト
 */
async function testAnalysisAPI() {
  log.info('5. 分析API E2Eテスト...');
  
  if (!fs.existsSync(config.testDataPath)) {
    log.warning('テストデータがないためスキップしました');
    results.warnings++;
    return false;
  }
  
  try {
    const formData = new FormData();
    formData.append('file', fs.createReadStream(config.testDataPath));
    formData.append('prompt', 'このデータの売上合計を計算し、月別の推移をグラフで表示してください');
    
    log.info('分析リクエストを送信中... (最大2分待機)');
    const startTime = Date.now();
    
    const response = await axios.post(
      `${config.backendUrl}/api/analysis/analyze`,
      formData,
      {
        headers: formData.getHeaders(),
        timeout: config.timeout,
      }
    );
    
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    log.success(`分析APIが正常に応答しました (HTTP ${response.status}, ${duration}秒)`);
    
    // レスポンスの妥当性チェック
    const data = response.data;
    
    if (data.resultText) {
      log.success('✓ resultText が含まれています');
      log.info(`  結果テキスト長: ${data.resultText.length} 文字`);
      log.info(`  結果テキスト (先頭100文字): ${data.resultText.substring(0, 100)}...`);
      results.passed++;
    } else {
      log.error('✗ resultText が含まれていません');
      results.failed++;
    }
    
    if (data.graphsData) {
      log.success(`✓ graphsData が含まれています (${data.graphsData.length}個)`);
      if (data.graphsData.length > 0) {
        log.info('  グラフ情報:');
        data.graphsData.forEach((graph, index) => {
          log.info(`    [${index + 1}] タイプ: ${graph.type}, タイトル: ${graph.title}`);
        });
      }
      results.passed++;
    } else {
      log.warning('✗ graphsData が含まれていません');
      results.warnings++;
    }
    
    // その他のフィールド確認
    const requiredFields = ['id', 'title', 'fileName', 'promptText', 'createdAt'];
    requiredFields.forEach((field) => {
      if (data[field] !== undefined) {
        log.success(`✓ ${field} が含まれています`);
      } else {
        log.warning(`✗ ${field} が含まれていません`);
        results.warnings++;
      }
    });
    
    return true;
  } catch (error) {
    log.error(`分析APIがエラーを返しました: ${error.message}`);
    if (error.response) {
      log.error(`HTTP ${error.response.status}: ${JSON.stringify(error.response.data)}`);
    }
    results.failed++;
    return false;
  }
}

/**
 * テスト実行
 */
async function runTests() {
  console.log('======================================');
  log.info('連携テスト開始');
  console.log('======================================');
  console.log('');
  
  // 各テストを順次実行
  await testFrontendHealth();
  console.log('');
  
  await testBackendHealth();
  console.log('');
  
  await testOllamaHealth();
  console.log('');
  
  await testDataExists();
  console.log('');
  
  await testAnalysisAPI();
  console.log('');
  
  // 結果サマリー
  console.log('======================================');
  log.info('テスト結果サマリー');
  console.log('======================================');
  log.success(`成功: ${results.passed} 件`);
  
  if (results.warnings > 0) {
    log.warning(`警告: ${results.warnings} 件`);
  }
  
  if (results.failed > 0) {
    log.error(`失敗: ${results.failed} 件`);
  } else {
    log.info(`失敗: ${results.failed} 件`);
  }
  
  console.log('');
  
  // 終了コード
  if (results.failed > 0) {
    log.error('連携テストが失敗しました');
    process.exit(1);
  } else {
    log.success('すべての連携テストが成功しました！');
    process.exit(0);
  }
}

// テスト実行
runTests().catch((error) => {
  log.error(`予期しないエラーが発生しました: ${error.message}`);
  console.error(error);
  process.exit(1);
});
