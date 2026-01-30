import React, { useState, useEffect } from 'react';
import { CharacterData, ScriptData } from '../types';
import { generateCharacterImage } from '../services/geminiService';

interface Props {
  script: ScriptData;
  onNext: (character: CharacterData) => void;
  onBack: () => void;
}

export const CharacterCreator: React.FC<Props> = ({ script, onNext, onBack }) => {
  const [description, setDescription] = useState(script.characterVisualDescription || '');
  const [loading, setLoading] = useState(false);
  const [character, setCharacter] = useState<CharacterData | null>(null);
  const [mode, setMode] = useState<'create' | 'upload' | 'history'>('create');
  const [history, setHistory] = useState<CharacterData[]>([]);

  useEffect(() => {
    const saved = localStorage.getItem('linklelab_characters');
    if (saved) {
      try {
        setHistory(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to load character history", e);
      }
    }
    if (script.characterVisualDescription && !description) {
        setDescription(script.characterVisualDescription);
    }
  }, [script.characterVisualDescription]);

  const saveToHistory = (char: CharacterData) => {
    // Limit history to 3 items to prevent Quota Exceeded error
    let updated = [char, ...history.filter(h => h.id !== char.id)].slice(0, 3);
    
    try {
        localStorage.setItem('linklelab_characters', JSON.stringify(updated));
        setHistory(updated);
    } catch (e: any) {
        console.warn("LocalStorage quota exceeded, attempting to clear old items.", e);
        // If still failing, try keeping only the new one
        try {
            updated = [char];
            localStorage.setItem('linklelab_characters', JSON.stringify(updated));
            setHistory(updated);
        } catch (retryError) {
             console.error("Could not save character to history due to storage limits.", retryError);
             // We still update state so the user can use it, just won't persist on reload
             setHistory(updated);
        }
    }
  };

  const handleCreate = async () => {
    if (!description) return;
    setLoading(true);
    try {
      const { base64, mimeType, refinedDescription } = await generateCharacterImage(description);
      const newChar: CharacterData = {
        id: Date.now().toString(),
        name: "Generated Character",
        description: description,
        visualDetails: refinedDescription,
        imageUrl: `data:${mimeType};base64,${base64}`,
        imageBase64: base64,
        createdAt: Date.now()
      };
      setCharacter(newChar);
      saveToHistory(newChar);
    } catch (e) {
      console.error(e);
      alert("キャラクター生成に失敗しました。");
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result as string;
        const base64 = result.split(',')[1];
        const newChar: CharacterData = {
          id: Date.now().toString(),
          name: file.name,
          description: "Uploaded Character",
          visualDetails: "A character matching the reference image", 
          imageUrl: result,
          imageBase64: base64,
          createdAt: Date.now()
        };
        setCharacter(newChar);
        saveToHistory(newChar);
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
       <div className="flex items-center justify-between mb-6">
        <button onClick={onBack} className="text-gray-400 hover:text-white">← 脚本に戻る</button>
        <h2 className="text-2xl font-bold text-white">キャラクターデザイン</h2>
        <div className="w-10"></div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="space-y-6">
           <div className="bg-slate-800 p-6 rounded-xl border border-slate-700">
             <div className="flex space-x-2 mb-6">
                <button 
                  onClick={() => setMode('create')}
                  className={`flex-1 py-2 text-xs rounded-md font-medium ${mode === 'create' ? 'bg-blue-600 text-white' : 'bg-slate-700 text-gray-300'}`}
                >
                  AI生成
                </button>
                <button 
                  onClick={() => setMode('upload')}
                  className={`flex-1 py-2 text-xs rounded-md font-medium ${mode === 'upload' ? 'bg-blue-600 text-white' : 'bg-slate-700 text-gray-300'}`}
                >
                  UPロード
                </button>
                <button 
                  onClick={() => setMode('history')}
                  className={`flex-1 py-2 text-xs rounded-md font-medium ${mode === 'history' ? 'bg-blue-600 text-white' : 'bg-slate-700 text-gray-300'}`}
                >
                  履歴
                </button>
             </div>

             {mode === 'create' && (
               <div className="space-y-4">
                 <p className="text-sm text-gray-400">
                   脚本に基づいたキャラクター設定（編集可能）:
                 </p>
                 <textarea
                   value={description}
                   onChange={(e) => setDescription(e.target.value)}
                   className="w-full h-40 bg-slate-900 border border-slate-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-blue-500 outline-none resize-none text-sm leading-relaxed"
                 />
                 <button
                    onClick={handleCreate}
                    disabled={loading || !description}
                    className={`w-full py-3 rounded-lg font-bold transition-all ${loading ? 'bg-purple-900 text-purple-300' : 'bg-purple-600 hover:bg-purple-500 text-white'}`}
                 >
                   {loading ? '一貫性プロンプトを作成中...' : 'キャラクターを生成'}
                 </button>
               </div>
             )}
             
             {mode === 'upload' && (
               <div className="border-2 border-dashed border-slate-600 rounded-lg p-8 text-center hover:bg-slate-700/50 transition-colors">
                 <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" id="char-upload" />
                 <label htmlFor="char-upload" className="cursor-pointer block">
                   <span className="text-4xl block mb-2">📂</span>
                   <span className="text-blue-400 font-medium">画像を選択</span>
                 </label>
               </div>
             )}

             {mode === 'history' && (
                <div className="space-y-2 max-h-[300px] overflow-y-auto">
                    {history.length === 0 && <p className="text-xs text-gray-500 text-center py-4">履歴はありません</p>}
                    {history.map((h) => (
                        <div key={h.id} onClick={() => setCharacter(h)} className={`flex items-center space-x-3 p-2 rounded cursor-pointer border ${character?.id === h.id ? 'border-blue-500 bg-blue-900/30' : 'border-slate-700 hover:bg-slate-700'}`}>
                            <img src={h.imageUrl} className="w-10 h-10 rounded object-cover" alt="History" />
                            <div className="overflow-hidden">
                                <p className="text-sm font-bold truncate text-white">{h.name}</p>
                                <p className="text-xs text-gray-500 truncate">{h.visualDetails}</p>
                            </div>
                        </div>
                    ))}
                </div>
             )}
           </div>
        </div>

        <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 flex flex-col items-center justify-center min-h-[400px]">
          {character ? (
            <div className="text-center w-full">
               <h3 className="text-lg font-bold text-white mb-2">主演アクター確定</h3>
               <div className="relative aspect-square w-full max-w-sm mx-auto rounded-lg overflow-hidden border-2 border-purple-500 shadow-2xl shadow-purple-900/40">
                 <img src={character.imageUrl} alt="Character" className="w-full h-full object-cover" />
               </div>
               <div className="mt-4 bg-slate-900 p-3 rounded text-left">
                  <p className="text-xs text-gray-500 uppercase font-bold mb-1">Veo用プロンプト設定:</p>
                  <p className="text-xs text-gray-300 italic line-clamp-3">{character.visualDetails}</p>
               </div>
               <button
                  onClick={() => onNext(character)}
                  className="mt-6 w-full max-w-sm bg-green-600 hover:bg-green-500 text-white py-3 rounded-lg font-bold shadow-lg"
               >
                 このキャラクターで動画制作へ →
               </button>
            </div>
          ) : (
            <div className="text-center text-gray-500">
              <div className="text-6xl mb-4 opacity-20">👤</div>
              <p>キャラクターを決定してください</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};