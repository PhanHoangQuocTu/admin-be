import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { loadEnvironment } from '../config/env.validation.js';
import { databaseOptions } from './database.options.js';

export default new DataSource(databaseOptions(loadEnvironment()));
