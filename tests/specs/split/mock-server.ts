import http from 'http';
import { AddressInfo } from 'net';

export interface MockServer {
    readonly url: string;
    readonly bodies: string[];
    readonly close: () => Promise<void>;
}

/** An OpenAI-compatible endpoint that answers each request with `answer(body)` and records every body */
export const startMockServer = async (answer: (body: string) => string): Promise<MockServer> => {
    const bodies: string[] = [];
    const server = http.createServer((request, response) => {
        let body = '';
        request.on('data', chunk => {
            body += chunk;
        });
        request.on('end', () => {
            bodies.push(body);
            response.writeHead(200, { 'Content-Type': 'application/json' });
            response.end(
                JSON.stringify({ choices: [{ index: 0, message: { role: 'assistant', content: answer(body) }, finish_reason: 'stop' }] })
            );
        });
    });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    return { url: `http://127.0.0.1:${port}`, bodies, close: () => new Promise<void>(resolve => server.close(() => resolve())) };
};

/** Two compatible providers on one mock endpoint: the multi-provider path with no API key */
export const mockProvidersConfig = (url: string): string =>
    [
        ['MOCK', 'm1'],
        ['MOCK2', 'm2'],
    ]
        .map(([name, model]) => `[${name}]\ncompatible=true\nurl=${url}\npath=/v1\nkey=sk-test\nmodel=${model}\nstream=false\n`)
        .join('');
