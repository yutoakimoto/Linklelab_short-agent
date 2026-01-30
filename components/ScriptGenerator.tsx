import React, { useState, useEffect } from 'react';
import { ScriptData, VisualPrompt } from '../types';
import { generateViralScript, generateNarration, playRawAudio } from '../services/geminiService';

interface Props {
  onNext: (script: ScriptData) => void;
}

export const ScriptGenerator: React.FC<Props> = ({ onNext }) => {
  const [topic, setTopic] = useState('');
  const [duration, setDuration] = useState<'30s' | '60s'>('30s');
  const [tone, setTone] = useState('High Energy');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  // generatedScript holds the source, but we edit directly on it
  const [script, setScript] = useState<ScriptData | null>(null);
  
  const [playingSection, setPlayingSection] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (!topic) return;
    setLoading(true);
    setError('');
    try {
      const result = await generateViralScript(topic, duration, tone);
      setScript(result);
    } catch (err: any) {
      setError(err.message || '脚本の生成に失敗しました');
    } finally {
      setLoading(false);
    }
  };

  const handlePlayAudio = async (text: string, sectionKey: string) => {
    if (playingSection) return;
    setPlayingSection(sectionKey);
    try {
      const base64Audio = await generateNarration(text);
      await playRawAudio(base64Audio);
      setTimeout(() => setPlayingSection(null), 1000); 
    } catch (err) {
      console.error(err);
      alert("音声生成に失敗しました");
      setPlayingSection(null);
    }
  };

  // Helper to update script fields
  const updateField = (field: keyof ScriptData, value: string) => {
    if (!script) return;
    setScript({ ...script, [field]: value });
  };

  // Helper to update specific visual prompt
  const updateVisualPrompt = (index: number, field: keyof VisualPrompt, value: string) => {
    if (!script) return;
    const newPrompts = [...script.visualPrompts];
    newPrompts[index] = { ...newPrompts[index], [field]: value };
    setScript({ ...script, visualPrompts: newPrompts });
  };

  return (
    <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-8">
      <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl h-fit">
        <h2 className="text-2xl font-bold mb-4 text-white">戦略と脚本</h2>
        <p className="text-slate-400 mb-6 text-sm">AIが検索トレンドを分析し、拡散されやすい脚本構成を作成します。</p>
        
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">ジャンル / トピック</label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="例: 古代ローマの雑学, ケトジェニックダイエットのコツ..."
              className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1">動画の長さ</label>
              <select 
                value={duration} 
                onChange={(e) => setDuration(e.target.value as any)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-white outline-none"
              >
                <option value="30s">30秒 (テンポ重視)</option>
                <option value="60s">60秒 (内容重視)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1">トーン</label>
              <select 
                value={tone} 
                onChange={(e) => setTone(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-white outline-none"
              >
                <option value="High Energy">ハイテンション</option>
                <option value="Mysterious">ミステリアス</option>
                <option value="Educational">教育・解説</option>
                <option value="Funny / Meme">面白・ネタ</option>
              </select>
            </div>
          </div>

          <button
            onClick={handleGenerate}
            disabled={loading || !topic}
            className={`w-full py-3 rounded-lg font-bold transition-all mt-4 
              ${loading ? 'bg-blue-900 text-blue-300 cursor-wait' : 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-900/50'}
            `}
          >
            {loading ? 'トレンド分析・執筆中...' : '脚本を生成する'}
          </button>
          
          {error && <p className="text-red-400 text-sm mt-2">{error}</p>}

          {script && script.trendingReferences.length > 0 && (
              <div className="mt-4 pt-4 border-t border-slate-700">
                <p className="text-xs text-gray-400 mb-2">参照ソース & トレンド:</p>
                <ul className="text-xs text-blue-400 space-y-1">
                  {script.trendingReferences.map((ref, idx) => (
                    <li key={idx}>
                      <a href={ref.url} target="_blank" rel="noreferrer" className="hover:underline truncate block">
                        • {ref.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
        </div>
      </div>

      <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl flex flex-col h-full min-h-[600px]">
        <div className="flex justify-between items-center mb-4">
            <h3 className="text-xl font-bold text-white">脚本エディタ</h3>
            {script && <span className="text-xs text-gray-400 bg-slate-900 px-2 py-1 rounded">※内容を自由に編集できます</span>}
        </div>

        {script ? (
          <div className="flex-1 overflow-y-auto space-y-6 pr-2">
            
            {/* Hook Section */}
            <div className="bg-slate-900 p-4 rounded-lg border-l-4 border-yellow-500">
              <div className="flex justify-between items-center mb-2">
                 <span className="text-xs uppercase tracking-wider text-yellow-500 font-bold">冒頭フック (0-3秒)</span>
                 <button 
                   onClick={() => handlePlayAudio(script.hook, 'hook')}
                   disabled={!!playingSection}
                   className={`text-xs px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-yellow-500 flex items-center gap-1 ${playingSection === 'hook' ? 'animate-pulse' : ''}`}
                 >
                   🔊 試聴
                 </button>
              </div>
              <textarea
                value={script.hook}
                onChange={(e) => updateField('hook', e.target.value)}
                className="w-full bg-slate-800 text-white p-2 rounded border border-slate-700 focus:border-yellow-500 outline-none text-lg font-medium resize-none"
                rows={2}
              />
            </div>
            
            {/* Body Section */}
            <div className="bg-slate-900 p-4 rounded-lg border-l-4 border-blue-500">
              <div className="flex justify-between items-center mb-2">
                 <span className="text-xs uppercase tracking-wider text-blue-500 font-bold">本編ストーリー</span>
                 <button 
                   onClick={() => handlePlayAudio(script.body, 'body')}
                   disabled={!!playingSection}
                   className={`text-xs px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-blue-500 flex items-center gap-1 ${playingSection === 'body' ? 'animate-pulse' : ''}`}
                 >
                   🔊 試聴
                 </button>
              </div>
              <textarea
                value={script.body}
                onChange={(e) => updateField('body', e.target.value)}
                className="w-full bg-slate-800 text-gray-300 p-2 rounded border border-slate-700 focus:border-blue-500 outline-none leading-relaxed resize-none"
                rows={6}
              />
            </div>

            {/* CTA Section */}
            <div className="bg-slate-900 p-4 rounded-lg border-l-4 border-red-500">
              <div className="flex justify-between items-center mb-2">
                 <span className="text-xs uppercase tracking-wider text-red-500 font-bold">アクション誘導 (CTA)</span>
                 <button 
                   onClick={() => handlePlayAudio(script.callToAction, 'cta')}
                   disabled={!!playingSection}
                   className={`text-xs px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-red-500 flex items-center gap-1 ${playingSection === 'cta' ? 'animate-pulse' : ''}`}
                 >
                   🔊 試聴
                 </button>
              </div>
              <textarea
                value={script.callToAction}
                onChange={(e) => updateField('callToAction', e.target.value)}
                className="w-full bg-slate-800 text-white p-2 rounded border border-slate-700 focus:border-red-500 outline-none font-bold resize-none"
                rows={2}
              />
            </div>
            
            {/* Visual Prompts Section */}
            <div className="bg-slate-900 p-4 rounded-lg border border-slate-700">
              <p className="text-xs text-gray-400 mb-4 font-bold">動画生成プロンプト (シーン設定):</p>
              <div className="space-y-4">
                {script.visualPrompts.map((vp, idx) => (
                   <div key={idx} className="bg-slate-800 p-3 rounded border border-slate-700">
                      <div className="flex justify-between mb-1">
                        <span className="text-blue-400 font-bold text-xs">Scene {idx + 1}</span>
                      </div>
                      <div className="space-y-2">
                        <div>
                            <label className="text-[10px] text-gray-500 block">日本語説明 (メモ用)</label>
                            <input 
                                value={vp.ja}
                                onChange={(e) => updateVisualPrompt(idx, 'ja', e.target.value)}
                                className="w-full bg-slate-900 text-xs text-gray-300 p-1 rounded border border-slate-700 outline-none"
                            />
                        </div>
                        <div>
                            <label className="text-[10px] text-purple-400 block">Veo用プロンプト (英語・Action)</label>
                            <textarea
                                value={vp.en}
                                onChange={(e) => updateVisualPrompt(idx, 'en', e.target.value)}
                                className="w-full bg-slate-900 text-xs text-gray-300 p-1 rounded border border-slate-700 focus:border-purple-500 outline-none resize-none"
                                rows={2}
                            />
                        </div>
                      </div>
                   </div>
                ))}
              </div>
            </div>

            <button
              onClick={() => onNext(script)}
              className="w-full mt-4 bg-green-600 hover:bg-green-500 text-white py-3 rounded-lg font-bold shadow-lg shadow-green-900/50"
            >
              内容を確定してキャラクター作成へ →
            </button>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-500 italic border-2 border-dashed border-slate-700 rounded-lg">
            左側のパネルで設定を入力し<br/>「脚本を生成する」を押してください
          </div>
        )}
      </div>
    </div>
  );
};