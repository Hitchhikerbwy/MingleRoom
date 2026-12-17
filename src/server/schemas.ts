import { z } from 'zod';
import { GATHERING_DESCRIPTION_LIMIT } from '../domain/constants';
export const contextSchema=z.object({occasion:z.enum(['orientation','class_group','friends']),familiarity:z.enum(['strangers','acquaintances','friends']),atmosphere:z.enum(['relaxed','lively']),playerCount:z.number().int().min(1).max(10),description:z.string().trim().max(GATHERING_DESCRIPTION_LIMIT).optional()});
export const createSchema=z.object({nickname:z.string().trim().min(1).max(24),mode:z.enum(['live','demo']),context:contextSchema});
export const commandSchema=z.object({expectedVersion:z.number().int().nonnegative()});
export const answerSchema=z.object({roundIndex:z.number().int().min(0).max(5),answer:z.discriminatedUnion('game',[z.object({game:z.literal('mind_match'),text:z.string().trim().min(1).max(40)}),z.object({game:z.literal('spectrum'),value:z.number().int().min(0).max(100)})])});
