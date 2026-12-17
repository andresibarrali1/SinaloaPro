import {defineConfig} from '@playwright/test';
import base from './playwright.voice-preset.config';
export default defineConfig({...base,testMatch:['explicit-save-policy.spec.ts','close-editor.spec.ts'],timeout:120000});
