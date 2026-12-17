import {defineConfig} from '@playwright/test';
import base from './playwright.voice-recorder.config';
export default defineConfig({...base,testMatch:'recording-indicator.spec.ts'});
