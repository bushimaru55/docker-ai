import express from 'express';
import cors from 'cors';
// import { AppDataSource } from './config/database';
import analysisRoutes from './routes/analysisRoutes';

const app = express();
const port = process.env.PORT || 3001;

// ミドルウェアの設定
app.use(cors({
  origin: true,
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ルートの設定
app.use('/api/analysis', analysisRoutes);

// 暫定的にDB接続を無効化
console.log('データベース接続をスキップしました（一時的）');

// サーバーの起動
app.listen(port, () => {
  console.log(`サーバーがポート${port}で起動しました`);
});

// データベース接続の初期化（暫定的に無効化）
// AppDataSource.initialize()
//   .then(() => {
//     console.log('データベース接続を初期化しました');
    
//     // サーバーの起動
//     app.listen(port, () => {
//       console.log(`サーバーがポート${port}で起動しました`);
//     });
//   })
//   .catch((error: Error) => {
//     console.error('データソース初期化中にエラーが発生しました:', error);
//   }); 