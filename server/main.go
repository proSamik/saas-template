// Package main is the entry point for the SaaS platform backend.
// It initializes the database connection, sets up HTTP routes, and starts the server.
// The server provides RESTful APIs for user authentication, profile management,
// and other core functionalities of the SaaS platform.
package main

import (
	"fmt"
	"log"
	"net/http"
	"os"

	"saas-server/database"
	"saas-server/handlers"
	"saas-server/middleware"

	"github.com/go-chi/chi/v5"
	"github.com/joho/godotenv"
	"github.com/rs/cors"
)

// main initializes and starts the HTTP server with the following steps:
// 1. Loads environment variables from .env file
// 2. Establishes database connection and initializes schema
// 3. Sets up authentication handlers and middleware
// 4. Configures routes for both public and protected endpoints
// 5. Configures CORS settings for cross-origin requests
// 6. Starts the HTTP server on the specified port
func main() {
	// Load environment variables
	if err := godotenv.Load(); err != nil {
		log.Fatal("Error loading .env file")
	}

	// Create database connection string
	dbURL := fmt.Sprintf(
		"host=%s port=%s user=%s password=%s dbname=%s sslmode=disable",
		os.Getenv("DB_HOST"),
		os.Getenv("DB_PORT"),
		os.Getenv("DB_USER"),
		os.Getenv("DB_PASSWORD"),
		os.Getenv("DB_NAME"),
	)

	// Initialize database
	db, err := database.New(dbURL)
	if err != nil {
		log.Fatal("Error connecting to database:", err)
	}
	defer db.Close()

	// Initialize router and handlers
	r := chi.NewRouter()
	authHandler := handlers.NewAuthHandler(db, os.Getenv("JWT_SECRET"))
	authMiddleware := middleware.NewAuthMiddleware(os.Getenv("JWT_SECRET"))

	// Configure CORS
	corsOrigin := os.Getenv("CORS_ORIGIN")
	log.Printf("Configuring CORS with origin: %s", corsOrigin)

	corsMiddleware := cors.New(cors.Options{
		AllowedOrigins: []string{
			corsOrigin,
			"https://accounts.google.com",
			"https://oauth2.googleapis.com",
		},
		AllowedMethods: []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders: []string{
			"Accept",
			"Authorization",
			"Content-Type",
			"X-CSRF-Token",
			"X-Requested-With",
			"Origin",
			"Access-Control-Request-Method",
			"Access-Control-Request-Headers",
		},
		ExposedHeaders:   []string{"X-CSRF-Token"},
		AllowCredentials: true,
		MaxAge:           300,  // Maximum value not ignored by any of major browsers
		Debug:            true, // Enable CORS debug logging
	})

	// Add custom CORS logging middleware
	corsWithLogging := func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			log.Printf("Incoming request - Method: %s, Path: %s, Origin: %s",
				r.Method, r.URL.Path, r.Header.Get("Origin"))
			corsMiddleware.Handler(next).ServeHTTP(w, r)
		})
	}

	// Apply global middleware
	r.Use(corsWithLogging)
	r.Use(middleware.CSRFMiddleware())

	// Public routes
	r.Get("/csrf-token", middleware.GetCSRFToken) // Endpoint to get CSRF token
	r.Post("/auth/register", authHandler.Register)
	r.Post("/auth/login", authHandler.Login)

	// Protected routes
	r.Group(func(r chi.Router) {
		r.Use(authMiddleware.RequireAuth)
		// Add protected routes here
	})

	// Start server
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	log.Printf("Server starting on port %s...\n", port)
	if err := http.ListenAndServe(":"+port, r); err != nil {
		log.Fatal(err)
	}
}
