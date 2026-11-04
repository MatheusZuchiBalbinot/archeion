import { fileTypeOf, type FileCategory, type UserId } from '@archeion/shared';

export type AiFailureCode = 'assistant_unavailable' | 'assistant_failed' | 'ai_quota_reached';

// What people do with the product, to count how it is used: never a name, a text, nor who they are.
export type ProductEvent =
	| {
			readonly name: 'file_uploaded';
			readonly ownerId: UserId;
			readonly category: FileCategory;
			readonly sizeBytes: number;
			readonly byLink: boolean;
	  }
	| { readonly name: 'file_previewed'; readonly ownerId: UserId; readonly category: FileCategory }
	| { readonly name: 'search_performed'; readonly ownerId: UserId; readonly scope: 'name' | 'content'; readonly hasResults: boolean }
	| { readonly name: 'share_link_created'; readonly ownerId: UserId; readonly hasPassword: boolean; readonly expiresInSeconds: number }
	| { readonly name: 'ai_request_failed'; readonly ownerId: UserId; readonly code: AiFailureCode };

export interface ProductEvents {
	// Never fails the work it describes: an event lost is a count off by one.
	record(event: ProductEvent): void;
}

export function categoryOf(fileName: string): FileCategory {
	return fileTypeOf(fileName)?.category ?? 'other';
}
