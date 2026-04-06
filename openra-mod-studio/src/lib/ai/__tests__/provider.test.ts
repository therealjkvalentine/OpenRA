import { describe, it, expect } from 'vitest';
import { detectProvider } from '../provider';

describe('AI Provider Detection', () => {
	it('detects Anthropic from sk-ant- prefix', () => {
		expect(detectProvider('sk-ant-api03-abc123').name).toBe('anthropic');
	});

	it('detects OpenAI from sk-proj- prefix', () => {
		expect(detectProvider('sk-proj-abc123456789012345678901234567890').name).toBe('openai');
	});

	it('detects OpenAI from long sk- prefix', () => {
		expect(detectProvider('sk-' + 'a'.repeat(50)).name).toBe('openai');
	});

	it('detects Replicate from r8_ prefix', () => {
		expect(detectProvider('r8_abc123').name).toBe('replicate');
	});

	it('detects Stability from key- prefix', () => {
		expect(detectProvider('key-abc123').name).toBe('stability');
	});

	it('detects Google from AIza prefix', () => {
		expect(detectProvider('AIza' + 'a'.repeat(35)).name).toBe('google');
	});

	it('returns unknown for unrecognized keys', () => {
		expect(detectProvider('random-key-123').name).toBe('unknown');
	});
});
