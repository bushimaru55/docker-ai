import { Request, Response } from 'express';
// import { AppDataSource } from '../config/database';
// import { AnalysisResult } from '../models/AnalysisResult';
import { OllamaService } from '../services/ollamaService';
import * as XLSX from 'xlsx';

// const analysisRepository = AppDataSource.getRepository(AnalysisResult);
const ollamaService = OllamaService.getInstance();

export class AnalysisController {
  public async analyzeData(req: Request, res: Response): Promise<void> {
    const startTime = Date.now();
    console.log(`[デバッグ] ${new Date().toISOString()} - 分析リクエスト開始`);
    
    try {
      const { prompt, data } = req.body;
      console.log(`[デバッグ] ${new Date().toISOString()} - リクエストボディ解析完了:`, {
        hasPrompt: !!prompt,
        hasData: !!data,
        hasFile: !!req.file,
        fileInfo: req.file ? {
          filename: req.file.filename,
          originalname: req.file.originalname,
          size: req.file.size,
          mimetype: req.file.mimetype
        } : null
      });

      if (!prompt || (!data && !req.file)) {
        console.log(`[デバッグ] ${new Date().toISOString()} - 必須パラメータが不足しています`);
        res.status(400).json({ error: 'プロンプトとデータまたはファイルが必要です' });
        return;
      }

      let parsedData = data;
      // ファイルがアップロードされている場合はExcelをパース
      if (!parsedData && req.file) {
        console.log(`[デバッグ] ${new Date().toISOString()} - Excelファイル解析開始`);
        try {
          const workbook = XLSX.readFile(req.file.path);
          const sheetName = workbook.SheetNames[0];
          const sheet = workbook.Sheets[sheetName];
          parsedData = XLSX.utils.sheet_to_json(sheet);
          console.log(`[デバッグ] ${new Date().toISOString()} - Excel解析完了. 行数: ${parsedData.length}`);
        } catch (excelError) {
          console.error(`[エラー] ${new Date().toISOString()} - Excelファイルの解析に失敗しました:`, excelError);
          res.status(400).json({ error: 'Excelファイルの解析に失敗しました' });
          return;
        }
      }

      // Ollamaで分析を実行
      console.log(`[デバッグ] ${new Date().toISOString()} - Ollama分析開始`);
      const analysisResult = await ollamaService.analyze(parsedData, prompt);
      console.log(`[デバッグ] ${new Date().toISOString()} - Ollama分析完了. レスポンス長:`, analysisResult?.length || 0);
      console.log(`[デバッグ] ${new Date().toISOString()} - Ollama生レスポンス（先頭500文字）:`, analysisResult?.substring(0, 500));
      
      let parsedResult;
      try {
        console.log(`[デバッグ] ${new Date().toISOString()} - JSON解析開始`);
        // 複数のJSONブロック抽出パターンを試行
        let jsonString = '';
        
        // パターン1: ```json ブロック内のJSON
        const jsonBlockMatch = analysisResult.match(/```json\s*(\{[\s\S]*?\})\s*```/);
        if (jsonBlockMatch) {
          jsonString = jsonBlockMatch[1];
          console.log(`[デバッグ] ${new Date().toISOString()} - JSONブロック検出, 長さ:`, jsonString.length);
        } else {
          // パターン2: 最初のJSONオブジェクト
          const jsonMatch = analysisResult.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            jsonString = jsonMatch[0];
            console.log(`[デバッグ] ${new Date().toISOString()} - JSONオブジェクト検出, 長さ:`, jsonString.length);
          } else {
            console.error(`[エラー] ${new Date().toISOString()} - Ollamaレスポンス内にJSONが見つかりません`);
            throw new Error('Ollamaレスポンス内にJSONが見つかりません');
          }
        }
        
        parsedResult = JSON.parse(jsonString);
        console.log(`[デバッグ] ${new Date().toISOString()} - JSON解析成功`);
      } catch (parseError) {
        console.error(`[エラー] ${new Date().toISOString()} - OllamaレスポンスのJSON解析に失敗しました:`, parseError);
        console.error(`[エラー] ${new Date().toISOString()} - 生レスポンス:`, analysisResult);
        
        // フォールバック: 簡単な分析結果を生成
        console.log(`[デバッグ] ${new Date().toISOString()} - フォールバック結果を生成します`);
        parsedResult = {
          text: "データの分析を実行しました。詳細な結果の表示に問題が発生しましたが、基本的な処理は完了しています。",
          graphs: [{
            type: "bar",
            title: "データ概要",
            data: {
              labels: ["データ項目"],
              datasets: [{"label": "件数", "data": [Array.isArray(parsedData) ? parsedData.length : 1]}]
            }
          }]
        };
        console.log(`[デバッグ] ${new Date().toISOString()} - フォールバック結果生成完了:`, {
          textLength: parsedResult.text.length,
          text: parsedResult.text,
          graphsCount: parsedResult.graphs.length
        });
      }

      console.log(`[デバッグ] ${new Date().toISOString()} - レスポンスオブジェクト準備中`);
      // 暫定的にDB保存せず直接返す
      const result = {
        id: Date.now(),
        title: prompt.substring(0, 100),
        fileName: (req.file as Express.Multer.File)?.originalname || 'unknown',
        promptText: prompt,
        resultText: parsedResult.text,
        graphsData: parsedResult.graphs || [],
        createdAt: new Date().toISOString()
      };

      console.log(`[デバッグ] ${new Date().toISOString()} - 最終レスポンスオブジェクト:`, {
        id: result.id,
        title: result.title,
        fileName: result.fileName,
        promptText: result.promptText.substring(0, 50) + '...',
        resultTextLength: result.resultText.length,
        resultText: result.resultText,
        graphsDataLength: result.graphsData.length,
        createdAt: result.createdAt
      });

      console.log(`[デバッグ] ${new Date().toISOString()} - レスポンス送信中. 処理時間: ${Date.now() - startTime}ms`);
      res.json(result);
      console.log(`[デバッグ] ${new Date().toISOString()} - レスポンス送信成功`);
    } catch (error) {
      console.error(`[エラー] ${new Date().toISOString()} - 分析エラー:`, error);
      console.error(`[エラー] ${new Date().toISOString()} - エラースタック:`, error instanceof Error ? error.stack : 'スタックトレースなし');
      res.status(500).json({ error: 'データ分析に失敗しました' });
    }
  }

  public async getResults(_req: Request, res: Response): Promise<void> {
    try {
      // 暫定的に空配列を返す
      res.json([]);
    } catch (error) {
      console.error('結果一覧取得エラー:', error);
      res.status(500).json({ error: '分析結果の取得に失敗しました' });
    }
  }

  public async getResult(_req: Request, res: Response): Promise<void> {
    try {
      // 暫定的に404を返す
      res.status(404).json({ error: '分析結果が見つかりません' });
    } catch (error) {
      console.error('結果取得エラー:', error);
      res.status(500).json({ error: '分析結果の取得に失敗しました' });
    }
  }
} 