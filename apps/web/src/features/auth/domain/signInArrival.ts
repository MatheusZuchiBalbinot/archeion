import { z } from 'zod';

export type SignInArrival = z.infer<typeof signInArrivalSchema>;

export type SignInNotice = SignInArrival['notice'];

// What a step that ends at the sign-in page hands it, in the router's state and never in the
// address: the email to fill in, and what just happened.
const signInArrivalSchema = z.object({
	email: z.string(),
	notice: z.enum(['emailConfirmed', 'passwordReset', 'emailChanged']),
});

/**
 * The arrival the router's state carries, checked: anything else (a state from another page, a
 * reload with none) is no arrival.
 */
export function signInArrivalOf(state: unknown): SignInArrival | null {
	const parsed = signInArrivalSchema.safeParse(state);

	return parsed.success ? parsed.data : null;
}
