import { Test } from '@nestjs/testing';
import { TrackingService } from './tracking.service';
import { trackingRedisService } from '../trackingRedis/trackingRedis.service';

it('starts with empty counters when Redis and ClickHouse have no events', async () => {
    const redis = { getData: async () => [undefined, undefined], setData: jest.fn() };
    const module = await Test.createTestingModule({
        providers: [
            TrackingService,
            { provide: 'Tracking', useValue: { find: async () => [] } },
            { provide: trackingRedisService, useValue: redis },
        ],
    }).compile();

    await expect(module.get(TrackingService).getDataFromRedis()).resolves.toEqual({});
    expect(redis.setData).not.toHaveBeenCalled();
});
