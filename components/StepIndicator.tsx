import React from 'react';
import { AppStep } from '../types';

interface StepIndicatorProps {
  currentStep: AppStep;
}

export const StepIndicator: React.FC<StepIndicatorProps> = ({ currentStep }) => {
  const steps = [
    { id: AppStep.API_KEY, label: 'アクセス' },
    { id: AppStep.SCRIPT, label: '構成・脚本' },
    { id: AppStep.CHARACTER, label: 'キャラクター' },
    { id: AppStep.VIDEO, label: '動画生成' },
  ];

  const getStepStatus = (stepId: AppStep) => {
    const stepOrder = [AppStep.API_KEY, AppStep.SCRIPT, AppStep.CHARACTER, AppStep.VIDEO];
    const currentIndex = stepOrder.indexOf(currentStep);
    const stepIndex = stepOrder.indexOf(stepId);

    if (stepIndex < currentIndex) return 'completed';
    if (stepIndex === currentIndex) return 'current';
    return 'pending';
  };

  return (
    <div className="w-full py-6 px-4 mb-8">
      <div className="flex items-center justify-center space-x-4">
        {steps.map((step, index) => {
          const status = getStepStatus(step.id);
          return (
            <div key={step.id} className="flex items-center">
              <div className={`flex items-center space-x-2 ${status === 'pending' ? 'opacity-40' : 'opacity-100'}`}>
                <div className={`
                  w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold border-2
                  ${status === 'completed' ? 'bg-green-500 border-green-500 text-white' : ''}
                  ${status === 'current' ? 'bg-blue-600 border-blue-600 text-white' : ''}
                  ${status === 'pending' ? 'border-gray-500 text-gray-500' : ''}
                `}>
                  {status === 'completed' ? '✓' : index + 1}
                </div>
                <span className={`text-sm font-medium hidden sm:block ${status === 'current' ? 'text-blue-400' : 'text-gray-400'}`}>
                  {step.label}
                </span>
              </div>
              {index < steps.length - 1 && (
                <div className="w-8 h-0.5 bg-gray-700 mx-4 hidden sm:block" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};