import swaggerJSDoc from "swagger-jsdoc";

const options: swaggerJSDoc.Options = {
  definition: {
    openapi: "3.0.3",
    info: {
      title: "Circle API",
      version: "1.0.0",
      description:
        "API docs untuk demo Circle (auth, threads, comments, follows, user).",
    },
    servers: [{ url: process.env.BASE_URL || "http://localhost:3000" }],
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      },
      schemas: {
        // ==== Schemas ====
        UserPublic: {
          type: "object",
          properties: {
            id: { type: "string", format: "uuid" },
            username: { type: "string" },
            full_name: { type: "string" },
            bio: { type: "string", nullable: true },
            photo_profile: { type: "string", nullable: true },
            cover_image: { type: "string", nullable: true },
          },
        },
        Thread: {
          type: "object",
          properties: {
            id: { type: "string" },
            content: { type: "string" },
            image: { type: "string", nullable: true },
            created_at: { type: "string", format: "date-time" },
            likes: { type: "integer" },
            reply: { type: "integer" },
            isLiked: { type: "boolean" },
            user: { $ref: "#/components/schemas/UserPublic" },
          },
        },
        Comment: {
          type: "object",
          properties: {
            id: { type: "string" },
            content: { type: "string" },
            image: { type: "string", nullable: true },
            created_at: { type: "string", format: "date-time" },
            isLiked: { type: "boolean" },
            likes: { type: "integer" },
            user: { $ref: "#/components/schemas/UserPublic" },
          },
        },
        FollowUser: {
          type: "object",
          properties: {
            id: { type: "string" },
            username: { type: "string" },
            full_name: { type: "string" },
            photo_profile: { type: "string", nullable: true },
            cover_image: { type: "string", nullable: true },
            isFollowedByMe: { type: "boolean" },
          },
        },
        AuthLoginRequest: {
          type: "object",
          required: ["identifier", "password"],
          properties: {
            identifier: { type: "string", example: "alice or alice@demo.com" },
            password: { type: "string", example: "password" },
          },
        },
        AuthLoginResponse: {
          type: "object",
          properties: {
            code: { type: "integer" },
            status: { type: "string" },
            data: {
              type: "object",
              properties: {
                token: { type: "string" },
                user: { $ref: "#/components/schemas/UserPublic" },
              },
            },
          },
        },
      },
    },
    security: [{ bearerAuth: [] }], // default pakai JWT kecuali endpoint publik
    paths: {
      // ==== AUTH ====
      "/api/auth/login": {
        post: {
          summary: "Login dengan email atau username",
          security: [], // public
          requestBody: {
            required: true,
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/AuthLoginRequest" } },
            },
          },
          responses: {
            "200": {
              description: "OK",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/AuthLoginResponse" },
                },
              },
            },
            "401": { description: "Invalid credentials" },
          },
        },
      },
      "/api/auth/register": {
        post: {
          summary: "Register user baru",
          security: [],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["full_name", "username", "email", "password"],
                  properties: {
                    full_name: { type: "string" },
                    username: { type: "string" },
                    email: { type: "string" },
                    password: { type: "string" },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "OK" } },
        },
      },

      // ==== USER ====
      "/api/user/me": {
        get: {
          summary: "Ambil profil saya",
          responses: {
            "200": {
              description: "OK",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      code: { type: "integer" },
                      status: { type: "string" },
                      data: {
                        type: "object",
                        properties: { user: { $ref: "#/components/schemas/UserPublic" } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      "/api/user/profile": {
        put: {
          summary: "Update nama/username/bio",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    full_name: { type: "string" },
                    username: { type: "string" },
                    bio: { type: "string" },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "OK" } },
        },
      },
      "/api/user/avatar": {
        put: {
          summary: "Upload avatar (multipart/form-data)",
          requestBody: {
            required: true,
            content: {
              "multipart/form-data": {
                schema: {
                  type: "object",
                  properties: { photo: { type: "string", format: "binary" } },
                },
              },
            },
          },
          responses: { "200": { description: "OK" } },
        },
      },
      "/api/user/cover": {
        put: {
          summary: "Upload cover (multipart/form-data)",
          requestBody: {
            required: true,
            content: {
              "multipart/form-data": {
                schema: {
                  type: "object",
                  properties: { photo: { type: "string", format: "binary" } },
                },
              },
            },
          },
          responses: { "200": { description: "OK" } },
        },
      },
      "/api/user/search": {
        get: {
          summary: "Cari user (query)",
          parameters: [
            { name: "query", in: "query", schema: { type: "string" }, required: true },
          ],
          responses: {
            "200": {
              description: "OK",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      code: { type: "integer" },
                      status: { type: "string" },
                      data: {
                        type: "array",
                        items: { $ref: "#/components/schemas/FollowUser" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      "/api/user/suggested": {
        get: {
          summary: "User suggestion",
          responses: { "200": { description: "OK" } },
        },
      },

      // ==== FOLLOWS ====
      "/api/follows": {
        get: {
          summary: "List followers/following",
          parameters: [
            {
              name: "tab",
              in: "query",
              required: true,
              schema: { type: "string", enum: ["followers", "following"] },
            },
          ],
          responses: { "200": { description: "OK" } },
        },
      },
      "/api/follows/toggle/{userId}": {
        post: {
          summary: "Toggle follow/unfollow user",
          parameters: [{ name: "userId", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "OK" } },
        },
      },

      // ==== THREADS ====
      "/api/threads": {
        get: { summary: "List threads", responses: { "200": { description: "OK" } } },
        post: {
          summary: "Create thread (text + optional image)",
          requestBody: {
            required: true,
            content: {
              "multipart/form-data": {
                schema: {
                  type: "object",
                  required: ["content"],
                  properties: {
                    content: { type: "string" },
                    image: { type: "string", format: "binary" },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "OK" } },
        },
      },
      "/api/threads/{id}": {
        get: {
          summary: "Detail thread",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "200": {
              description: "OK",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Thread" } } },
            },
          },
        },
      },
      "/api/threads/{id}/like": {
        post: {
          summary: "Like/unlike thread",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "OK" } },
        },
      },
      "/api/threads/{id}/comments": {
        get: {
          summary: "List comments by thread",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "OK" } },
        },
        post: {
          summary: "Create comment (text + optional image)",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          requestBody: {
            required: true,
            content: {
              "multipart/form-data": {
                schema: {
                  type: "object",
                  required: ["content"],
                  properties: {
                    content: { type: "string" },
                    image: { type: "string", format: "binary" },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "OK" } },
        },
      },
    },
  },
  apis: [],
};

export const swaggerSpec = swaggerJSDoc(options);