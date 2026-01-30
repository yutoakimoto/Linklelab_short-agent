import React, { useState, useRef, useEffect } from 'react';
import { CharacterData, ScriptData } from '../types';
import { generateVeoVideo, generateNarration } from '../services/geminiService';

interface Props {
  script: ScriptData;
  character: CharacterData;
  onBack: () => void;
}

export const VideoProducer: React.FC<Props> = ({ script, character, onBack }) => {
  const [videoUrls, setVideoUrls] = useState<string[]>([]);
  const [generatingIndex, setGeneratingIndex] = useState<number>(-1);
  const [statusText, setStatusText] = useState('');
  
  const [currentPlayIndex, setCurrentPlayIndex] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Merge State
  const [isMerging, setIsMerging] = useState(false);
  const [mergeProgress, setMergeProgress] = useState('');
  
  // Audio Download State
  const [downloadingAudio, setDownloadingAudio] = useState<string | null>(null);

  const isGenerating = generatingIndex >= 0 && generatingIndex < script.visualPrompts.length;
  const isAllDone = videoUrls.length === script.visualPrompts.length && videoUrls.length > 0;

  // Cost Estimation
  const costPerClipYen = 25; 
  const totalCostEstimate = script.visualPrompts.length * costPerClipYen;

  const handleGenerateAll = async () => {
    setVideoUrls([]);
    setCurrentPlayIndex(0);
    
    for (let i = 0; i < script.visualPrompts.length; i++) {
        setGeneratingIndex(i);
        const promptObj = script.visualPrompts[i];
        
        if (i > 0) {
            for (let cd = 10; cd > 0; cd--) {
                setStatusText(`レート制限回避のため待機中... ${cd}秒`);
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
        }

        setStatusText(`シーン ${i + 1} 生成中... 「${promptObj.ja.substring(0, 10)}...」`);
        
        try {
            const url = await generateVeoVideo(
                promptObj.en, 
                character, 
                script.settingVisualDescription
            );
            setVideoUrls(prev => [...prev, url]);
        } catch (e: any) {
            console.error(e);
            setStatusText(`エラー (シーン ${i + 1}): ${e.message}`);
            setGeneratingIndex(-1);
            alert(`生成中にエラーが発生しました。\n${e.message}\nしばらく待ってから再試行してください。`);
            return;
        }
    }
    setGeneratingIndex(script.visualPrompts.length);
    setStatusText("全シーン完了！自動再生を開始します");
  };

  const handleVideoEnded = () => {
     if (currentPlayIndex < videoUrls.length - 1) {
         setCurrentPlayIndex(prev => prev + 1);
     } else {
         setCurrentPlayIndex(0); // Loop
     }
  };

  useEffect(() => {
    if (videoRef.current && videoUrls[currentPlayIndex]) {
        videoRef.current.src = videoUrls[currentPlayIndex];
        videoRef.current.play().catch(() => {});
    }
  }, [currentPlayIndex, videoUrls]);

  // --- Feature: Download Audio ---
  const handleDownloadAudio = async (type: 'Hook' | 'Body' | 'CTA', text: string) => {
      if (!text) return;
      setDownloadingAudio(type);
      try {
          const base64 = await generateNarration(text);
          const binaryString = atob(base64);
          const len = binaryString.length;
          const bytes = new Uint8Array(len);
          for (let i = 0; i < len; i++) { bytes[i] = binaryString.charCodeAt(i); }
          
          const wavBuffer = createWavHeader(bytes.length, 24000, 1, 16);
          const wavBlob = new Blob([wavBuffer, bytes], { type: 'audio/wav' });
          
          const url = URL.createObjectURL(wavBlob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${type}_narration.wav`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
      } catch (e) {
          console.error(e);
          alert("音声ダウンロードに失敗しました");
      } finally {
          setDownloadingAudio(null);
      }
  };

  // Feature: Download Script Text
  const handleDownloadScript = () => {
    const content = `
TITLE: ${script.title}
TOPIC: ${script.topic}

[HOOK]
${script.hook}

[BODY]
${script.body}

[CTA]
${script.callToAction}

[VISUAL PROMPTS]
${script.visualPrompts.map((vp, i) => `${i+1}. ${vp.ja} (En: ${vp.en})`).join('\n')}

[CHARACTER]
${script.characterVisualDescription}

[SETTING]
${script.settingVisualDescription}
    `.trim();

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${script.title || 'script'}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const createWavHeader = (dataLength: number, sampleRate: number, numChannels: number, bitsPerSample: number) => {
      const header = new ArrayBuffer(44);
      const view = new DataView(header);
      const writeString = (offset: number, string: string) => {
          for (let i = 0; i < string.length; i++) {
              view.setUint8(offset + i, string.charCodeAt(i));
          }
      };
      writeString(0, 'RIFF');
      view.setUint32(4, 36 + dataLength, true);
      writeString(8, 'WAVE');
      writeString(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, numChannels, true);
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate * numChannels * (bitsPerSample / 8), true);
      view.setUint16(32, numChannels * (bitsPerSample / 8), true);
      view.setUint16(34, bitsPerSample, true);
      writeString(36, 'data');
      view.setUint32(40, dataLength, true);
      return header;
  };

  // --- Feature: Merge Videos ---
  const handleMergeVideos = async () => {
    if (videoUrls.length === 0) return;
    setIsMerging(true);
    setMergeProgress('準備中...');

    try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const video = document.createElement('video');
        // NOTE: Blob URLs are same-origin. crossOrigin='anonymous' is strictly not needed and can sometimes cause issues with local blobs.
        video.muted = true; // Important for play() without user gesture
        
        video.src = videoUrls[0];
        await new Promise(r => video.onloadedmetadata = r);
        
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        
        // Check for supported mime types
        let mimeType = 'video/webm; codecs=vp9';
        if (!MediaRecorder.isTypeSupported(mimeType)) {
            mimeType = 'video/webm'; // Fallback
            if (!MediaRecorder.isTypeSupported(mimeType)) {
                throw new Error("This browser does not support WebM recording.");
            }
        }

        const stream = canvas.captureStream(30); 
        const recorder = new MediaRecorder(stream, { mimeType });
        const chunks: Blob[] = [];
        
        recorder.ondataavailable = (e) => {
            if (e.data.size > 0) chunks.push(e.data);
        };
        
        recorder.start();

        if (!ctx) throw new Error("Canvas context failed");

        for (let i = 0; i < videoUrls.length; i++) {
            setMergeProgress(`シーン ${i + 1}/${videoUrls.length} を記録中...`);
            
            video.src = videoUrls[i];
            
            // Add timeout race to prevent hanging
            await new Promise<void>((resolve, reject) => {
                const timeout = setTimeout(() => reject(new Error("Video load timeout")), 10000);
                
                video.onloadeddata = () => {
                    video.play().then(() => {
                        const draw = () => {
                            if (video.paused || video.ended) return;
                            ctx.drawImage(video, 0, 0);
                            requestAnimationFrame(draw);
                        };
                        draw();
                    }).catch(reject);
                };
                
                video.onended = () => {
                    clearTimeout(timeout);
                    resolve();
                };
                video.onerror = (e) => {
                    clearTimeout(timeout);
                    reject(e);
                };
            });
        }
        
        setMergeProgress('ファイナライズ中...');
        recorder.stop();
        
        await new Promise(r => recorder.onstop = r);
        
        const blob = new Blob(chunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `merged_video_${Date.now()}.webm`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
    } catch (e: any) {
        console.error(e);
        alert(`動画の結合に失敗しました: ${e.message}`);
    } finally {
        setIsMerging(false);
        setMergeProgress('');
    }
  };

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <button onClick={onBack} className="text-gray-400 hover:text-white">← キャラクターに戻る</button>
        <h2 className="text-2xl font-bold text-white">制作スタジオ (Veo 3)</h2>
        <div className="bg-slate-800 px-4 py-1 rounded-full border border-slate-700 flex items-center gap-2">
            <span className="text-xs text-gray-400">予想コスト:</span>
            <span className="text-sm font-bold text-yellow-400">約 {totalCostEstimate}円</span>
            <span className="text-[10px] text-gray-500">({script.visualPrompts.length}クリップ)</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-1 space-y-6">
          
          <div className="bg-slate-900 p-4 rounded-xl border border-blue-900/50">
             <h4 className="text-xs text-blue-400 font-bold uppercase mb-1">Context / 舞台設定</h4>
             <p className="text-xs text-gray-300 italic">{script.settingVisualDescription}</p>
          </div>

          <div className="bg-slate-800 p-6 rounded-xl border border-slate-700">
            <h3 className="font-bold text-white mb-4">ストーリーボード</h3>
            
            <div className="space-y-4 mb-6 max-h-[400px] overflow-y-auto pr-2">
               {script.visualPrompts.map((vp, i) => (
                  <div key={i} className={`p-3 rounded border ${generatingIndex === i ? 'border-blue-500 bg-blue-900/20' : 'border-slate-700 bg-slate-900'}`}>
                      <div className="flex justify-between items-center mb-1">
                          <span className="text-xs font-bold text-gray-400">シーン {i + 1}</span>
                          {videoUrls[i] ? <span className="text-green-400 text-xs">✓ 生成済</span> : <span className="text-gray-600 text-xs">待機中</span>}
                      </div>
                      <p className="text-xs text-white">{vp.ja}</p>
                  </div>
               ))}
            </div>

            <button
              onClick={handleGenerateAll}
              disabled={isGenerating || isAllDone}
              className={`w-full py-4 rounded-lg font-bold text-white shadow-lg transition-all mb-4
                ${isGenerating
                  ? 'bg-slate-700 cursor-not-allowed animate-pulse' 
                  : isAllDone ? 'bg-green-600 hover:bg-green-500' : 'bg-gradient-to-r from-blue-600 to-purple-600 hover:scale-[1.02]'
                }
              `}
            >
              {isGenerating ? '一貫性を保持して生成中...' : isAllDone ? '生成完了 (再生中)' : `全シーンを一括生成 (約${totalCostEstimate}円)`}
            </button>

            {isAllDone && (
                <div className="space-y-4 pt-4 border-t border-slate-700">
                    <div>
                        <p className="text-xs font-bold text-gray-400 mb-2">📥 ナレーション音声 (TTS) ダウンロード</p>
                        <div className="flex gap-2 mb-2">
                            <button 
                                onClick={() => handleDownloadAudio('Hook', script.hook)}
                                disabled={!!downloadingAudio}
                                className="flex-1 py-2 bg-slate-700 hover:bg-slate-600 text-xs text-white rounded transition-colors"
                            >
                                Hook
                            </button>
                            <button 
                                onClick={() => handleDownloadAudio('Body', script.body)}
                                disabled={!!downloadingAudio}
                                className="flex-1 py-2 bg-slate-700 hover:bg-slate-600 text-xs text-white rounded transition-colors"
                            >
                                Body
                            </button>
                            <button 
                                onClick={() => handleDownloadAudio('CTA', script.callToAction)}
                                disabled={!!downloadingAudio}
                                className="flex-1 py-2 bg-slate-700 hover:bg-slate-600 text-xs text-white rounded transition-colors"
                            >
                                CTA
                            </button>
                        </div>
                        <button 
                           onClick={handleDownloadScript}
                           className="w-full py-2 bg-slate-800 border border-slate-600 hover:bg-slate-700 text-xs text-gray-300 rounded"
                        >
                           📄 脚本テキストをダウンロード (.txt)
                        </button>
                    </div>
                    
                    <div>
                        <p className="text-xs font-bold text-gray-400 mb-2">🎞️ 動画ファイル</p>
                        <button
                            onClick={handleMergeVideos}
                            disabled={isMerging}
                            className={`w-full py-3 rounded text-sm font-bold flex items-center justify-center gap-2 ${isMerging ? 'bg-slate-700 text-gray-400' : 'bg-purple-700 hover:bg-purple-600 text-white'}`}
                        >
                            {isMerging ? mergeProgress : '1本の動画として結合・保存 (.webm)'}
                        </button>
                        <p className="text-[10px] text-gray-500 mt-1 text-center">※結合には再生時間分の処理時間がかかります。タブを閉じないでください。</p>
                    </div>
                </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-2 bg-black rounded-xl border border-slate-800 overflow-hidden relative min-h-[600px] flex flex-col items-center justify-center">
          {isGenerating && (
             <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/80 backdrop-blur-sm">
                <div className="w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-6"></div>
                <h3 className="text-xl font-bold text-white animate-pulse">{statusText}</h3>
                <p className="text-gray-400 text-sm mt-2">API制限回避のため、ゆっくり生成しています。</p>
             </div>
          )}

          {isMerging && (
             <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/90 backdrop-blur">
                <div className="w-12 h-12 border-4 border-purple-500 border-t-transparent rounded-full animate-spin mb-4"></div>
                <h3 className="text-lg font-bold text-white">動画を結合中...</h3>
                <p className="text-purple-300 text-sm mt-2">{mergeProgress}</p>
                <p className="text-gray-500 text-xs mt-4">ブラウザ上で録画処理を行っています。<br/>完了まで操作せずにお待ちください。</p>
             </div>
          )}

          {videoUrls.length > 0 ? (
            <div className="relative w-full h-full flex flex-col items-center justify-center bg-gray-900">
               <video 
                 ref={videoRef}
                 controls 
                 className="max-h-[600px] shadow-2xl rounded-lg"
                 style={{ aspectRatio: '9/16' }}
                 onEnded={handleVideoEnded}
               />
               <div className="flex space-x-1 mt-4">
                  {videoUrls.map((_, idx) => (
                      <div 
                        key={idx} 
                        className={`h-1 w-8 rounded-full cursor-pointer transition-all ${currentPlayIndex === idx ? 'bg-blue-500 w-12' : 'bg-gray-700'}`}
                        onClick={() => setCurrentPlayIndex(idx)}
                      />
                  ))}
               </div>
               <p className="text-xs text-gray-400 mt-2">シーン {currentPlayIndex + 1} / {videoUrls.length}</p>

               {isAllDone && (
                   <div className="absolute top-4 right-4 space-x-2 bg-black/50 p-2 rounded backdrop-blur">
                     <p className="text-xs text-white mb-1">個別ダウンロード:</p>
                     {videoUrls.map((url, idx) => (
                        <a key={idx} href={url} download={`scene_${idx+1}.mp4`} className="block text-xs text-blue-300 hover:text-white hover:underline">
                        Scene {idx + 1} (.mp4)
                        </a>
                     ))}
                   </div>
               )}
            </div>
          ) : (
            <div className="text-center p-12">
               <div className="w-24 h-40 border-2 border-slate-700 rounded mx-auto mb-4 flex items-center justify-center bg-slate-900">
                  <span className="text-slate-600 text-4xl">▶</span>
               </div>
               <h3 className="text-slate-500 font-medium">ショート動画スタジオ</h3>
               <p className="text-slate-600 text-sm max-w-md mx-auto mt-2">
                 Veo 3が指定されたキャラクターと舞台設定を守りながら、<br/>
                 ストーリー性のある連続したシーンを生成します。
               </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};