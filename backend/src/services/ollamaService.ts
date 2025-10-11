import axios from 'axios';
import { config } from 'dotenv';

config();

const OLLAMA_API_URL = process.env.OLLAMA_API_URL || 'http://ollama:11434';

export interface AnalysisRequest {
  prompt: string;
  data: any;
}

export class OllamaService {
  private static instance: OllamaService;

  private constructor() {}

  public static getInstance(): OllamaService {
    if (!OllamaService.instance) {
      OllamaService.instance = new OllamaService();
    }
    return OllamaService.instance;
  }

  public async analyze(data: any[], prompt: string): Promise<any> {
    const startTime = Date.now();
    console.log(`[デバッグ] ${new Date().toISOString()} - OllamaService: 分析開始`);
    
    // データを制限してパフォーマンスを向上
    const MAX_ROWS = 3; // さらに少なくして確実性を向上
    const limitedData = data.slice(0, MAX_ROWS);
    console.log(`[デバッグ] ${new Date().toISOString()} - OllamaService: データを${MAX_ROWS}行に制限しました`);
    
    // 非常にシンプルなプロンプトに変更
    const analysisPrompt = `以下のデータを分析してください：
${JSON.stringify(limitedData, null, 2)}

要求：${prompt}

以下のJSON形式で簡潔に回答してください：
{
  "text": "分析結果の説明",
  "graphs": [{
    "type": "bar",
    "title": "グラフタイトル",
    "data": {
      "labels": ["ラベル1", "ラベル2"],
      "datasets": [{"label": "データ", "data": [数値1, 数値2]}]
    }
  }]
}`;

    console.log(`[デバッグ] ${new Date().toISOString()} - OllamaService: プロンプト長: ${analysisPrompt.length}文字`);

    try {
      const TIMEOUT = 120000; // 2分
      console.log(`[デバッグ] ${new Date().toISOString()} - OllamaService: リクエスト送信先 ${OLLAMA_API_URL}/api/generate、タイムアウト: ${TIMEOUT}ms`);
      
      const response = await axios.post(`${OLLAMA_API_URL}/api/generate`, {
        model: 'llama3.2:1b',
        prompt: analysisPrompt,
        stream: false,
        options: {
          num_predict: 800, // より多くのトークンを許可
          num_ctx: 2048,
          temperature: 0.1, // より一貫した出力
          repeat_penalty: 1.1
        }
      }, {
        timeout: TIMEOUT,
        headers: {
          'Content-Type': 'application/json'
        }
      });

      const responseData = response.data as { response: string };
      console.log(`[デバッグ] ${new Date().toISOString()} - OllamaService: レスポンス受信完了. ステータス: ${response.status}, レスポンス長: ${responseData.response?.length || 0}`);
      console.log(`[デバッグ] ${new Date().toISOString()} - OllamaService: 処理時間: ${Date.now() - startTime}ms`);
      
      return responseData.response;
    } catch (error: any) {
      console.error(`[エラー] ${new Date().toISOString()} - OllamaService: 分析が失敗しました。経過時間: ${Date.now() - startTime}ms`);
      
      if (error?.isAxiosError || error?.response || error?.request) {
        if (error.code === 'ECONNABORTED') {
          console.error(`[エラー] ${new Date().toISOString()} - OllamaService: リクエストタイムアウト`);
          throw new Error('Ollama分析が2分後にタイムアウトしました');
        } else if (error.response) {
          console.error(`[エラー] ${new Date().toISOString()} - OllamaService: HTTPエラー:`, {
            status: error.response.status,
            statusText: error.response.statusText,
            data: error.response.data
          });
          throw new Error(`Ollama APIエラー: ${error.response.status} ${error.response.statusText}`);
        } else if (error.request) {
          console.error(`[エラー] ${new Date().toISOString()} - OllamaService: ネットワークエラー - レスポンス未受信`);
          throw new Error('Ollamaサービスへの接続に失敗しました');
        }
      }
      
      console.error(`[エラー] ${new Date().toISOString()} - OllamaService: 不明なエラー:`, error);
      throw new Error('Ollamaによるデータ分析に失敗しました');
    }
  }
}
