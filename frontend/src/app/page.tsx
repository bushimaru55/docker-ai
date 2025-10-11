'use client';

import { useState } from 'react';
import { Box, Container, Typography, Paper, CircularProgress } from '@mui/material';
import FileUpload from '@/components/FileUpload';
import PromptInput from '@/components/PromptInput';
import AnalysisResult from '@/components/AnalysisResult';

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [prompt, setPrompt] = useState('');
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const handleFileUpload = (file: File) => {
    console.log(`[デバッグ] ${new Date().toISOString()} - ファイルアップロード完了:`, {
      name: file.name,
      size: file.size,
      type: file.type
    });
    setFile(file);
  };

  const handlePromptSubmit = async (prompt: string) => {
    const startTime = Date.now();
    console.log(`[デバッグ] ${new Date().toISOString()} - プロンプト送信処理開始:`, { 
      prompt: prompt.substring(0, 100) + (prompt.length > 100 ? '...' : ''),
      hasFile: !!file,
      fileName: file?.name 
    });
    
    if (!file) {
      console.log(`[デバッグ] ${new Date().toISOString()} - ファイル未選択のため処理中断`);
      return;
    }
    
    console.log(`[デバッグ] ${new Date().toISOString()} - 分析処理開始...`);
    setLoading(true);
    
    // タイムアウト設定（5分）
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      console.error(`[エラー] ${new Date().toISOString()} - リクエストタイムアウト（5分経過）`);
      controller.abort();
    }, 5 * 60 * 1000);
    
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('prompt', prompt);
      
      console.log(`[デバッグ] ${new Date().toISOString()} - FormData準備完了、リクエスト送信先: http://localhost:3001/api/analysis/analyze`);
      
      const response = await fetch('http://localhost:3001/api/analysis/analyze', {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      console.log(`[デバッグ] ${new Date().toISOString()} - レスポンス受信完了:`, {
        status: response.status,
        statusText: response.statusText,
        ok: response.ok,
        headers: Object.fromEntries(response.headers.entries())
      });

      if (!response.ok) {
        throw new Error(`HTTPエラー! ステータス: ${response.status}`);
      }

      console.log(`[デバッグ] ${new Date().toISOString()} - レスポンスJSON解析開始...`);
      const data = await response.json();
      console.log(`[デバッグ] ${new Date().toISOString()} - レスポンスデータ解析成功:`, {
        hasId: !!data.id,
        hasTitle: !!data.title,
        hasResultText: !!data.resultText,
        hasGraphsData: !!data.graphsData,
        resultTextLength: data.resultText?.length || 0,
        graphsDataLength: data.graphsData?.length || 0,
        processingTime: Date.now() - startTime
      });
      
      // バックエンドのレスポンス形式をフロントエンドの期待する形式に変換
      const transformedResult = {
        text: data.resultText || '',
        graphs: data.graphsData || []
      };
      
      console.log(`[デバッグ] ${new Date().toISOString()} - 結果データ変換完了:`, {
        originalResultText: data.resultText,
        transformedText: transformedResult.text,
        textLength: transformedResult.text.length,
        graphsCount: transformedResult.graphs.length,
        fullTransformedResult: transformedResult
      });
      
      setResult(transformedResult);
      console.log(`[デバッグ] ${new Date().toISOString()} - 結果ステート更新成功`);
    } catch (error) {
      clearTimeout(timeoutId);
      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          console.error(`[エラー] ${new Date().toISOString()} - タイムアウトによりリクエストが中断されました`);
        } else {
          console.error(`[エラー] ${new Date().toISOString()} - 分析処理失敗:`, {
            name: error.name,
            message: error.message,
            stack: error.stack
          });
        }
      } else {
        console.error(`[エラー] ${new Date().toISOString()} - 不明なエラーにより分析失敗:`, error);
      }
    } finally {
      console.log(`[デバッグ] ${new Date().toISOString()} - ローディング状態解除. 合計処理時間: ${Date.now() - startTime}ms`);
      setLoading(false);
    }
  };

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Typography variant="h4" component="h1" gutterBottom>
        ローカルLLM分析システム
      </Typography>
      
      <Box sx={{ mb: 4 }}>
        <Paper sx={{ p: 3 }}>
          <FileUpload onFileUpload={handleFileUpload} />
        </Paper>
      </Box>

      <Box sx={{ mb: 4 }}>
        <Paper sx={{ p: 3 }}>
          <PromptInput onSubmit={handlePromptSubmit} disabled={!file || loading} />
        </Paper>
      </Box>

      {loading && (
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', my: 4 }}>
          <CircularProgress />
          <Typography sx={{ mt: 2 }}>分析中...</Typography>
        </Box>
      )}

      {result && !loading && (
        <Box sx={{ mb: 4 }}>
          <Paper sx={{ p: 3 }}>
            <AnalysisResult result={result} />
          </Paper>
        </Box>
      )}
    </Container>
  );
} 