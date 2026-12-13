import { startKeepAlive } from './keep-alive.js';

describe('startKeepAlive', () => {
  const logger = { log: vi.fn(), warn: vi.fn() };

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('does nothing without RENDER_EXTERNAL_URL', () => {
    expect(startKeepAlive(undefined, 1000, logger)).toBeNull();
  });

  it('pings /api/health every interval and survives network errors', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('ECONNRESET'))
      .mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const timer = startKeepAlive('https://warmink.onrender.com/', 1000, logger)!;
    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(1000);
    clearInterval(timer);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledWith('https://warmink.onrender.com/api/health', expect.anything());
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });
});
