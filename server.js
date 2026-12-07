import fastify, { FastifyError }  from "fastify"; 

const PORT =  Number(process.env.PORT) || 8080;

const HOST = process.env.HOST || '0.0.0.0' ;

const fastify =  Fastify( {
   logger: process.env.LOG !== 'off',
})