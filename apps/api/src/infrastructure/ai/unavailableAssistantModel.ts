import type { AssistantModel } from '../../application/ai/assistantModel';
import { AssistantUnavailableError } from '../../domain/errors';

// Without an API key the API still starts; only the assistant says it is not set up.
export const unavailableAssistantModel: AssistantModel = {
	isAvailable: false,
	converse: () => Promise.reject(new AssistantUnavailableError('No ANTHROPIC_API_KEY is configured')),
};
