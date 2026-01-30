import { GoogleGenAI, Type, HarmCategory, HarmBlockThreshold, GenerateContentResponse } from "@google/genai";
import { ScriptData, GroundingSource, CharacterData } from "../types";

const getAiClient = async () => {
  if (window.aistudio && window.aistudio.hasSelectedApiKey) {
     const hasKey = await window.aistudio.hasSelectedApiKey();
     if(!hasKey) {
        throw new Error("API Key not selected");
     }
  }
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

export const checkApiKey = async (): Promise<boolean> => {
    if (window.aistudio) {
        return await window.aistudio.hasSelectedApiKey();
    }
    return !!process.env.API_KEY;
};

export const promptSelectKey = async () => {
    if (window.aistudio) {
        await window.aistudio.openSelectKey();
    }
};

// Utility for retrying operations on 429 errors
const retryWithBackoff = async <T>(operation: () => Promise<T>, retries = 3, baseDelay = 5000): Promise<T> => {
    for (let i = 0; i < retries; i++) {
        try {
            return await operation();
        } catch (error: any) {
            // Check for 429 or "RESOURCE_EXHAUSTED"
            const isRateLimit = error.status === 429 || 
                                (error.message && error.message.includes('429')) || 
                                (error.message && error.message.includes('RESOURCE_EXHAUSTED'));
            
            if (isRateLimit && i < retries - 1) {
                const delay = baseDelay * Math.pow(2, i); // 5s, 10s, 20s
                console.warn(`Rate limit hit. Retrying in ${delay}ms...`);
                await new Promise(resolve => setTimeout(resolve, delay));
                continue;
            }
            throw error;
        }
    }
    throw new Error("Max retries exceeded");
};

export const generateViralScript = async (topic: string, duration: '30s' | '60s', tone: string): Promise<ScriptData> => {
  const ai = await getAiClient();
  const charLimit = duration === '30s' ? "120〜150文字" : "280〜320文字";
  const sceneCount = duration === '30s' ? 4 : 7;

  // --- STEP 1: Research Phase (Use Google Search) ---
  // We separate this step to avoid conflict between Tool use and JSON Schema enforcement in a single turn.
  let researchSummary = "";
  const sources: { title: string; url: string }[] = [];

  try {
      const researchPrompt = `
        Research current viral trends and key interesting facts about: "${topic}".
        Find 3 specific hooks or surprising angles that would work for a YouTube Short.
        Output a summary in Japanese.
      `;

      const researchResponse = await retryWithBackoff<GenerateContentResponse>(async () => {
        return await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: researchPrompt,
            config: {
                tools: [{ googleSearch: {} }], // Enable Search here
                safetySettings: [
                    { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
                    { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
                    { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
                    { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
                ]
            }
        });
      });

      researchSummary = researchResponse.text || "";
      
      // Extract sources from Grounding Metadata
      const chunks = researchResponse.candidates?.[0]?.groundingMetadata?.groundingChunks;
      if (chunks) {
        chunks.forEach((chunk: any) => {
            if (chunk.web) sources.push({ title: chunk.web.title, url: chunk.web.uri });
        });
      }
      
  } catch (e) {
      console.warn("Search step failed, proceeding with internal knowledge.", e);
      researchSummary = "No external search data available. Use internal knowledge.";
  }

  // --- STEP 2: Script Generation Phase (Strict JSON) ---
  const scriptSchema = {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING },
      hook: { type: Type.STRING, description: "Japanese spoken text (0-3s)" },
      body: { type: Type.STRING, description: "Japanese spoken text (Story)" },
      callToAction: { type: Type.STRING, description: "Japanese spoken text (End)" },
      characterVisualDescription: { type: Type.STRING, description: "Detailed English description of character" },
      settingVisualDescription: { type: Type.STRING, description: "Detailed English description of background" },
      visualPrompts: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            en: { type: Type.STRING, description: "Action description (English)" },
            ja: { type: Type.STRING, description: "Scene description (Japanese)" },
          },
          required: ["en", "ja"],
        },
      },
      estimatedDuration: { type: Type.NUMBER },
    },
    required: ["title", "hook", "body", "callToAction", "characterVisualDescription", "settingVisualDescription", "visualPrompts"],
  };

  const draftingPrompt = `
    You are a professional YouTube Shorts director. Create a viral video plan based on the research below.
    
    RESEARCH DATA:
    ${researchSummary}
    
    Topic: ${topic}
    Duration: ${duration} (${charLimit})
    Tone: ${tone}

    CRITICAL INSTRUCTION FOR CONSISTENCY:
    You must define a SINGLE visual theme for the entire video to ensure continuity.
    1. Define "characterVisualDescription": A detailed physical description of the main character (English).
    2. Define "settingVisualDescription": The consistent background environment where the video takes place (English).
    3. Define "visualPrompts": A sequence of actions. For each prompt, ONLY describe the ACTION (e.g., "looking at camera surprised", "running forward"). Do NOT re-describe the character or background here.
    
    Generate exactly ${sceneCount} visual prompts.
  `;

  const response = await retryWithBackoff<GenerateContentResponse>(async () => {
      return await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: draftingPrompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: scriptSchema,
          safetySettings: [
            { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
            { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
            { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
            { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
          ]
        }
      });
  });

  const text = response.text;
  
  if (!text) {
      const candidate = response.candidates?.[0];
      const finishReason = candidate?.finishReason;
      console.error("Script generation failed. Response:", response);
      throw new Error(`Script generation failed (Reason: ${finishReason || 'Unknown'}). Please try again.`);
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    console.error("JSON Parse Error", e, text);
    throw new Error("Failed to parse the script JSON. Please try again.");
  }

  return { ...data, topic, trendingReferences: sources };
};

export const generateCharacterImage = async (description: string): Promise<{ base64: string, mimeType: string, refinedDescription: string }> => {
  const ai = await getAiClient();
  
  // First, let Gemini refine the description
  const refinePrompt = `Refine this character description for an AI image generator to be highly consistent and detailed. Focus on physical traits, clothing, and colors. Output ONLY the English description string. Input: ${description}`;
  const refineRes = await retryWithBackoff<GenerateContentResponse>(() => ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: refinePrompt
  }));
  const refinedDescription = refineRes.text?.trim() || description;

  const response = await retryWithBackoff<GenerateContentResponse>(() => ai.models.generateContent({
    model: 'gemini-3-pro-image-preview',
    contents: {
      parts: [{ text: `Character Design Sheet: ${refinedDescription}. White background, full body shot, neutral lighting, 4k resolution.` }]
    },
    config: {
      imageConfig: { aspectRatio: "1:1", imageSize: "2K" }
    }
  }));

  const parts = response.candidates?.[0]?.content?.parts || [];
  for (const part of parts) {
    if (part.inlineData) {
      return {
        base64: part.inlineData.data,
        mimeType: part.inlineData.mimeType,
        refinedDescription
      };
    }
  }
  throw new Error("No image generated");
};

export const generateVeoVideo = async (
  actionPrompt: string, 
  character: CharacterData,
  settingDescription: string
): Promise<string> => {
  const ai = await getAiClient();
  
  const fullPrompt = `
    SUBJECT: ${character.visualDetails}.
    SETTING: ${settingDescription}.
    ACTION: The character is ${actionPrompt}.
    STYLE: Cinematic lighting, photorealistic, 4k, high fidelity. 
    CONSTRAINT: Maintain exact character appearance and background details from the start frame. This is a continuous shot.
  `.trim();

  let model = 'veo-3.1-fast-generate-preview';
  
  const videoParams: any = {
    model: model,
    prompt: fullPrompt,
    config: {
      numberOfVideos: 1,
      resolution: '1080p',
      aspectRatio: '9:16'
    }
  };

  if (character.imageBase64) {
    videoParams.image = {
      imageBytes: character.imageBase64,
      mimeType: 'image/png'
    };
  }

  // Use Retry Logic specifically for Veo as it is prone to rate limits
  let operation = await retryWithBackoff(async () => {
      return await ai.models.generateVideos(videoParams);
  }, 3, 10000); // More aggressive backoff for video (10s base)

  while (!operation.done) {
    await new Promise(resolve => setTimeout(resolve, 5000));
    operation = await ai.operations.getVideosOperation({ operation: operation });
  }

  const videoUri = operation.response?.generatedVideos?.[0]?.video?.uri;
  if (!videoUri) throw new Error("Video generation failed: No URI returned.");

  const downloadUrl = `${videoUri}&key=${process.env.API_KEY}`;
  const videoResponse = await fetch(downloadUrl);
  
  if (!videoResponse.ok) {
      throw new Error(`Failed to download video: ${videoResponse.statusText}`);
  }
  
  const videoBlob = await videoResponse.blob();
  return URL.createObjectURL(videoBlob);
};

// --- TTS Audio Handling ---
let audioContext: AudioContext | null = null;
const getAudioContext = () => {
  if (!audioContext) {
    audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
  }
  return audioContext;
};
export const generateNarration = async (text: string): Promise<string> => {
  const ai = await getAiClient();
  const response = await retryWithBackoff<GenerateContentResponse>(() => ai.models.generateContent({
    model: 'gemini-2.5-flash-preview-tts',
    contents: { parts: [{ text }] },
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } }
    }
  }));
  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) throw new Error("No audio content generated");
  return base64Audio;
};
export const playRawAudio = async (base64String: string) => {
    const ctx = getAudioContext();
    const binaryString = atob(base64String);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) { bytes[i] = binaryString.charCodeAt(i); }
    const dataInt16 = new Int16Array(bytes.buffer);
    const frameCount = dataInt16.length;
    const buffer = ctx.createBuffer(1, frameCount, 24000);
    const channelData = buffer.getChannelData(0);
    for (let i = 0; i < frameCount; i++) { channelData[i] = dataInt16[i] / 32768.0; }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start();
};