import { randomUUID } from 'node:crypto';
import type { Writable } from 'node:stream';
import cookie from '@fastify/cookie';
import swagger from '@fastify/swagger';
import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';

import type { Config } from '../../config';
import { activityRoutes } from './routes/activityRoutes';
import { albumRoutes } from './routes/albumRoutes';
import { assistantRoutes } from './routes/assistantRoutes';
import { authRoutes, type AuthRoutesOptions } from './routes/authRoutes';
import { clientErrorRoutes } from './routes/clientErrorRoutes';
import { collectionRoutes } from './routes/collectionRoutes';
import { copyRoutes } from './routes/copyRoutes';
import { credentialRoutes } from './routes/credentialRoutes';
import { documentRoutes } from './routes/documentRoutes';
import { eventRoutes } from './routes/eventRoutes';
import { folderLinkRoutes } from './routes/folderLinkRoutes';
import { folderRoutes } from './routes/folderRoutes';
import { healthRoutes } from './routes/healthRoutes';
import { noteRoutes } from './routes/noteRoutes';
import { publicAlbumRoutes, type PublicAlbumRoutesOptions } from './routes/publicAlbumRoutes';
import { publicFolderLinkRoutes, type PublicFolderLinkRoutesOptions } from './routes/publicFolderLinkRoutes';
import { publicShareRoutes, type PublicShareRoutesOptions } from './routes/publicShareRoutes';
import { publicUploadLinkRoutes, type PublicUploadLinkRoutesOptions } from './routes/publicUploadLinkRoutes';
import { rewindRoutes } from './routes/rewindRoutes';
import { ruleRoutes } from './routes/ruleRoutes';
import { searchRoutes } from './routes/searchRoutes';
import { sessionRoutes } from './routes/sessionRoutes';
import { shareRoutes } from './routes/shareRoutes';
import { starRoutes } from './routes/starRoutes';
import { trashRoutes } from './routes/trashRoutes';
import { uploadLinkRoutes } from './routes/uploadLinkRoutes';
import { uploadRoutes } from './routes/uploadRoutes';
import { versionRoutes } from './routes/versionRoutes';
import { viewRoutes } from './routes/viewRoutes';
import type { AppServices } from './appServices';
import { buildClientAddressOf } from './clientAddress';
import { registerCompression } from './compression';
import { refuseClosedToDemo } from './demoGuard';
import { registerErrorHandling } from './errorHandling';
import { registerLoadShedding } from './loadShedding';
import { buildLoggerOptions } from './logging';
import { OPENAPI_DOCUMENT } from './openApiDocument';
import { registerRateLimits, type AccountPasswordGuard } from './rateLimits';
import { registerRequestMetrics } from './requestMetrics';
import { requireSameOrigin } from './sameOrigin';
import { registerSecurityHeaders } from './securityHeaders';
import { registerCurrentUser, requireSession } from './session';

export type BuildAppInput = {
	readonly config: Config;
	readonly services: AppServices;
	// Where the JSON logs go; stdout when absent. Tests pass a stream to read them.
	readonly logStream?: Writable;
};

type SessionScopeOptions = AppServices & {
	readonly guardAccountPassword: AccountPasswordGuard;
};

// The API only exchanges small JSON: files go straight between the browser and S3.
const BODY_LIMIT_BYTES = 64 * 1024;

// A request has this long to arrive whole, head and body: 64 KB of JSON take far less. Without it
// a client sending a byte now and then holds its connection, and its slot, for as long as it likes.
export const REQUEST_TIMEOUT_MS = 10_000;
// No idle timeout on the socket (`connectionTimeout`): an assistant turn writes nothing for minutes
// before it answers. Between requests, the keep-alive timeout closes the connection.
// Node looks for requests past their deadline only this often (30 s by default).
const TIMEOUT_CHECK_INTERVAL_MS = 1000;
const SERVER_TIMEOUTS = {
	requestTimeout: REQUEST_TIMEOUT_MS,
	http: { headersTimeout: REQUEST_TIMEOUT_MS, connectionsCheckingInterval: TIMEOUT_CHECK_INTERVAL_MS },
};

/**
 * Builds the Fastify app with every route registered, ready to listen or to be injected in tests.
 */
export async function buildApp(input: BuildAppInput): Promise<FastifyInstance> {
	const { config, services, logStream } = input;
	const loggerInput = { level: config.logLevel, stream: logStream };
	const logger = buildLoggerOptions(loggerInput);
	const app = Fastify({ logger, bodyLimit: BODY_LIMIT_BYTES, genReqId: () => randomUUID(), ...SERVER_TIMEOUTS });
	const clientAddressOf = buildClientAddressOf(config.originSecret);

	app.setValidatorCompiler(validatorCompiler);
	app.setSerializerCompiler(serializerCompiler);
	registerErrorHandling(app);
	registerSecurityHeaders(app);
	registerRequestMetrics(app);
	registerCurrentUser(app);
	requireSameOrigin(app, config.appOrigin);
	await app.register(cookie);
	await registerCompression(app);
	// Only gathers the routes' schemas into a document; it serves nothing.
	await app.register(swagger, OPENAPI_DOCUMENT);
	const { guardLinkPassword, guardAccountPassword, forgetAccountTries } = await registerRateLimits(
		app,
		clientAddressOf,
		services.failedPasswordTries,
	);

	// After the rate limits and before any route, so every route has its hooks.
	registerLoadShedding(app);
	// Field by field: a route anyone can call holds only the use cases it serves.
	const authOptions: AuthRoutesOptions = {
		guardAccountPassword,
		forgetAccountTries,
		clientAddressOf,
		isDemoMode: config.isDemoMode,
		signUp: services.signUp,
		confirmEmail: services.confirmEmail,
		signInWithPassword: services.signInWithPassword,
		signInToDemo: services.signInToDemo,
		requestPasswordReset: services.requestPasswordReset,
		resetPassword: services.resetPassword,
		confirmEmailChange: services.confirmEmailChange,
		signOut: services.signOut,
		recordFailedSignIn: services.recordFailedSignIn,
	};
	const publicShareOptions: PublicShareRoutesOptions = {
		guardLinkPassword,
		resolvePublicShare: services.resolvePublicShare,
		grantShareAccess: services.grantShareAccess,
		unlockPublicShare: services.unlockPublicShare,
	};
	const publicUploadLinkOptions: PublicUploadLinkRoutesOptions = {
		guardLinkPassword,
		resolveUploadLink: services.resolveUploadLink,
		unlockUploadLink: services.unlockUploadLink,
		startLinkUpload: services.startLinkUpload,
		completeLinkUpload: services.completeLinkUpload,
		discardLinkUpload: services.discardLinkUpload,
	};
	const publicAlbumOptions: PublicAlbumRoutesOptions = { guardLinkPassword, describeAlbum: services.describeAlbum, openAlbum: services.openAlbum };
	const publicFolderLinkOptions: PublicFolderLinkRoutesOptions = {
		guardLinkPassword,
		describeFolderLink: services.describeFolderLink,
		browseFolderLink: services.browseFolderLink,
		downloadFromFolderLink: services.downloadFromFolderLink,
	};

	await app.register(healthRoutes, { version: config.version, checkDatabase: services.checkDatabase, isWorkerAlive: services.isWorkerAlive });
	await app.register(clientErrorRoutes);
	await app.register(authRoutes, authOptions);
	await app.register(publicShareRoutes, publicShareOptions);
	await app.register(publicUploadLinkRoutes, publicUploadLinkOptions);
	await app.register(publicAlbumRoutes, publicAlbumOptions);
	await app.register(publicFolderLinkRoutes, publicFolderLinkOptions);
	await app.register(registerSessionScope, { ...services, guardAccountPassword });

	return app;
}

// Everything registered here needs a signed-in person.
async function registerSessionScope(scope: FastifyInstance, services: SessionScopeOptions): Promise<void> {
	requireSession(scope, services.authenticateSession);
	refuseClosedToDemo(scope);
	await scope.register(sessionRoutes, services);
	await scope.register(credentialRoutes, services);
	await scope.register(folderRoutes, services);
	await scope.register(uploadRoutes, services);
	await scope.register(copyRoutes, services);
	await scope.register(trashRoutes, services);
	await scope.register(shareRoutes, services);
	await scope.register(viewRoutes, services);
	await scope.register(starRoutes, services);
	await scope.register(searchRoutes, services);
	await scope.register(activityRoutes, services);
	await scope.register(collectionRoutes, services);
	await scope.register(noteRoutes, services);
	await scope.register(albumRoutes, services);
	await scope.register(documentRoutes, services);
	await scope.register(rewindRoutes, services);
	await scope.register(versionRoutes, services);
	await scope.register(assistantRoutes, services);
	await scope.register(uploadLinkRoutes, services);
	await scope.register(folderLinkRoutes, services);
	await scope.register(ruleRoutes, services);
	await scope.register(eventRoutes, services);
}
