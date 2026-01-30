import React, { useState, useEffect } from 'react';
import { AppStep, ScriptData, CharacterData } from './types';
import { StepIndicator } from './components/StepIndicator';
import { ScriptGenerator } from './components/ScriptGenerator';
import { CharacterCreator } from './components/CharacterCreator';
import { VideoProducer } from './components/VideoProducer';
import { checkApiKey, promptSelectKey } from './services/geminiService';

const App: React.FC = () => {
  const [currentStep, setCurrentStep] = useState<AppStep>(AppStep.API_KEY);
  const [scriptData, setScriptData] = useState<ScriptData | null>(null);
  const [characterData, setCharacterData] = useState<CharacterData | null>(null);
  const [keyError, setKeyError] = useState(false);

  useEffect(() => {
    // Initial check for API Key availability
    const init = async () => {
      try {
        const hasKey = await checkApiKey();
        if (hasKey) {
          setCurrentStep(AppStep.SCRIPT);
        }
      } catch (e) {
        console.error("Error checking API key", e);
      }
    };
    init();
  }, []);

  const handleKeySelection = async () => {
    try {
      setKeyError(false);
      await promptSelectKey();
      // We assume success if no error thrown, proceed to app
      // In a real scenario, we might want to verify key works, but for now we trust the flow
      setCurrentStep(AppStep.SCRIPT);
    } catch (e) {
      setKeyError(true);
      console.error(e);
    }
  };

  const renderContent = () => {
    switch (currentStep) {
      case AppStep.API_KEY:
        return (
          <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
             <div className="bg-gradient-to-r from-blue-600 to-purple-600 p-1 rounded-full mb-6">
               <div className="bg-slate-900 rounded-full p-4">
                 <span className="text-4xl">✨</span>
               </div>
             </div>
             <h1 className="text-4xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-purple-400">
               Linklelab_shortagent
             </h1>
             <p className="text-gray-400 max-w-md mb-8 leading-relaxed">
               <strong>Veo 3</strong> と <strong>Gemini 3 Pro</strong> を使用して、一貫した高品質なYouTubeショート動画を作成します。<br/>
               脚本、一貫したキャラクター、そして動画をわずか数分で生成します。
             </p>
             
             <div className="bg-slate-800 p-8 rounded-xl border border-slate-700 max-w-md w-full shadow-2xl">
                <p className="text-sm text-gray-300 mb-6">
                  Veo 3 動画生成機能を使用するには、課金が有効化された Google AI Studio アカウントの接続が必要です。
                </p>
                <button 
                  onClick={handleKeySelection}
                  className="w-full bg-white text-slate-900 font-bold py-3 rounded-lg hover:bg-gray-100 transition-colors flex items-center justify-center space-x-2"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/></svg>
                  <span>Google Cloud APIキーを選択</span>
                </button>
                {keyError && (
                  <p className="text-red-400 text-xs mt-3">
                    選択に失敗したか、キャンセルされました。もう一度お試しください。
                    <br/>
                    <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" className="underline">課金ドキュメントを表示</a>
                  </p>
                )}
             </div>
          </div>
        );
      
      case AppStep.SCRIPT:
        return (
          <ScriptGenerator 
            onNext={(data) => {
              setScriptData(data);
              setCurrentStep(AppStep.CHARACTER);
            }} 
          />
        );

      case AppStep.CHARACTER:
        return scriptData ? (
          <CharacterCreator 
            script={scriptData}
            onNext={(data) => {
              setCharacterData(data);
              setCurrentStep(AppStep.VIDEO);
            }}
            onBack={() => setCurrentStep(AppStep.SCRIPT)}
          />
        ) : null;

      case AppStep.VIDEO:
        return scriptData && characterData ? (
          <VideoProducer 
            script={scriptData}
            character={characterData}
            onBack={() => setCurrentStep(AppStep.CHARACTER)}
          />
        ) : null;
      
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      <nav className="border-b border-slate-800 bg-slate-950/50 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 bg-gradient-to-tr from-blue-500 to-purple-500 rounded-lg"></div>
            <span className="font-bold text-lg tracking-tight">Linklelab<span className="text-blue-400">_shortagent</span></span>
          </div>
          <div className="text-xs text-gray-500 border border-slate-800 px-2 py-1 rounded">
             Powered by Veo 3 & Gemini 3
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 py-8">
        {currentStep !== AppStep.API_KEY && (
          <StepIndicator currentStep={currentStep} />
        )}
        {renderContent()}
      </main>
    </div>
  );
};

export default App;