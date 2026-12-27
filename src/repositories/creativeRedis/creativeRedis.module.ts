import { Module } from '@nestjs/common';
import { RedisModule } from '@nestjs-modules/ioredis';
import { config } from 'dotenv'
import Redis from "ioredis";

config()

const creativeUrl = process.env.REDIS_CREATIVE;
if (!creativeUrl) throw new Error('REDIS_CREATIVE is required');

const redisProvider2 = {
    provide: 'creative',
    useFactory: () => new Redis(creativeUrl),
};

@Module({
    providers: [redisProvider2],
    imports: [RedisModule.forRootAsync({
        useFactory: ()=> ({
            type: 'single',
            url: creativeUrl,
        })
        // url: `statsRedis://${process.env.REDIS_USERNAME}:${process.env.REDIS_PASSWORD}@${process.env.REDIS_HOST}:${process.env.REDIS_PORT}`
    })],
    exports: [RedisModule, redisProvider2],
})
export class creoRedis {}
