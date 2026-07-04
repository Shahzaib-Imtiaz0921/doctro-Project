# Healthcare Platform - Implementation Tasks

## PHASE 1: Core Setup & Database

### Task 1.1: Project Setup with Node.js/Express/TypeScript
- Create package.json with dependencies: express, typescript, dotenv, cors, helmet
- Set up TypeScript configuration (tsconfig.json)
- Create folder structure: src/models, src/services, src/controllers, src/middleware, src/config, src/utils
- Create .env.example with database and port configuration
- Set up development scripts (dev, build, start)
- Verify build compiles without errors

### Task 1.2: Database Connection & Configuration
- Create src/config/database.ts for PostgreSQL connection pooling
- Set up connection pool with 10 connections
- Create migration runner setup
- Test connection with simple query
- Add graceful shutdown for database connections

### Task 1.3: User Table & Migration
- Create User model in src/models/User.ts
- Create migration to add users table with columns: id, email, passwordHash, role, isActive, emailVerified, createdAt, updatedAt
- Add indexes on email (UNIQUE) and role
- Add constraints and validations
- Run migration and verify table creation

### Task 1.4: Doctor Profile Table & Migration
- Create DoctorProfile model with all required fields
- Create migration for doctor_profiles table with foreign key to users
- Add indexes on doctor_id, medicalLicenseNumber (UNIQUE), subscription_status
- Add constraints for years_of_experience >= 0, average_rating 0-5
- Run migration and verify

### Task 1.5: Patient Profile Table & Migration
- Create PatientProfile model
- Create migration for patient_profiles table with foreign key to users
- Add proper field types for enums (gender, allergies array, medicalConditions array)
- Add indexes on patient_id
- Run migration and verify

### Task 1.6: Supporting Tables (Specialization, Symptom, TimeSlot, Appointment, Payment)
- Create migrations for:
  - specializations table (id, name UNIQUE, description, category, isActive)
  - symptoms table (id, name UNIQUE, description, relatedSpecializations, severity, duration, isActive)
  - time_slots table (doctor_id FK, dayOfWeek, startTime, endTime, slotDurationMinutes, maxPatientsPerSlot, isActive, isRecurring)
  - appointments table (patient_id FK, doctor_id FK, slot_id FK, appointmentDateTime, status enum, appointmentType, paymentStatus)
  - payments table (user_id FK, userRole, paymentType, amount, paymentStatus, appointmentId FK optional)
- Add all required indexes and constraints
- Run all migrations and verify

### Task 1.7: Receipt & Review Tables
- Create migrations for:
  - receipts table (appointment_id FK, receipt_number UNIQUE, patient_id FK, doctor_id FK, totalAmount, pdfUrl)
  - reviews table (patient_id FK, doctor_id FK, appointment_id FK UNIQUE, rating 1-5, title, reviewText, status enum, helpfulCount, notHelpfulCount)
  - payment_methods table (user_id FK, paymentMethod encrypted, isDefault)
- Add constraints and indexes
- Run migrations and verify

### Task 1.8: Seed Database with Base Data
- Create seed file with:
  - 10 sample specializations (Cardiology, Orthopedics, Dermatology, etc.)
  - 20 sample symptoms mapped to specializations
  - Sample users and profiles for testing
- Run seed script
- Verify data with sample queries

---

## PHASE 2: Authentication & Doctor Services

### Task 2.1: Password Hashing & Validation Utility
- Create src/utils/passwordUtils.ts with:
  - hashPassword(password) using bcrypt
  - verifyPassword(password, hash)
  - validatePasswordStrength(password) - check for uppercase, lowercase, digit, special char, 8+ chars
- Add unit tests for all functions

### Task 2.2: JWT Token Service
- Create src/services/tokenService.ts with:
  - generateToken(userId, role, email) - 1 hour expiry
  - generateRefreshToken(userId) - 7 day expiry
  - verifyToken(token)
  - verifyRefreshToken(token)
- Use JWT secret from environment variables
- Add unit tests

### Task 2.3: Authentication Controller & Endpoints
- Create src/controllers/authController.ts with:
  - POST /api/auth/register/doctor - validates input, hashes password, creates User + DoctorProfile
  - POST /api/auth/register/patient - validates input, hashes password, creates User + PatientProfile
  - POST /api/auth/login - validates credentials, returns JWT token
  - POST /api/auth/logout - invalidates token (optional session storage)
- Add input validation middleware
- Add error handling and return proper HTTP codes

### Task 2.4: Email Verification System
- Create src/services/emailService.ts with:
  - sendVerificationEmail(email, token) - queue verification email
  - sendPasswordResetEmail(email, token) - queue reset email
  - sendAppointmentConfirmation(email, appointmentDetails) - queue confirmation
- Integrate with SendGrid or similar (mock for now)
- Add retry logic for failed sends

### Task 2.5: Doctor Profile Service - Create & Read
- Create src/services/doctorService.ts with:
  - createDoctorProfile(userId, profileData) - validates license uniqueness, creates profile
  - getDoctorProfile(doctorId) - returns complete profile with specializations
  - searchDoctors(filters) - search by specialization, location, rating
- Add input validation and error handling
- Add unit tests

### Task 2.6: Doctor Profile Update & Specializations
- Extend doctorService with:
  - updateDoctorProfile(doctorId, updates) - atomic updates, audit trail
  - addSpecialization(doctorId, specializationId)
  - removeSpecialization(doctorId, specializationId)
  - getSpecializations() - return all active specializations
- Add authorization checks (doctor can only update own profile)
- Add audit logging to separate table

### Task 2.7: Time Slot Management
- Create src/services/timeSlotService.ts with:
  - createRecurringSlots(doctorId, config) - creates slots for next 12 weeks
  - getAvailableSlots(doctorId, date)  - returns slots with occupancy
  - updateSlot(slotId, updates) - enable/disable/modify
  - deleteSlot(slotId) - prevent if has bookings
- Add validation: start < end, duration divides range evenly
- Add unit tests

### Task 2.8: Subscription Service
- Create src/services/subscriptionService.ts with:
  - getSubscriptionStatus(doctorId)
  - checkSubscriptionActive(doctorId) - boolean check
  - renewSubscription(doctorId, period, paymentMethod)
- Connect to Payment service (task 4.2)
- Add expiration date calculations
- Add unit tests

### Task 2.9: Authentication Middleware & RBAC
- Create src/middleware/authMiddleware.ts with:
  - authenticateToken - verify JWT and attach user to request
  - authorizeRole(allowedRoles) - check user role
- Create role permission matrix
- Add to all protected routes

### Task 2.10: Unit Tests for Phase 2
- Write comprehensive tests for:
  - Password hashing and validation
  - JWT token generation and verification
  - Doctor registration flow
  - Profile CRUD operations
  - Time slot creation with recurring logic
  - Subscription status checks
- Target 80%+ code coverage for Phase 2

---

## PHASE 3: Patient Service & Appointments

### Task 3.1: Patient Profile Service
- Create src/services/patientService.ts with:
  - createPatientProfile(userId, profileData)
  - getPatientProfile(patientId)
  - updatePatientProfile(patientId, updates)
  - updateMedicalHistory(patientId, conditions, allergies)
- Add date of birth validation (past, 13+ years old)
- Add emergency contact validation
- Add unit tests

### Task 3.2: Symptom Recording Service
- Extend patientService with:
  - recordSymptoms(patientId, symptomArray) - store symptoms with timestamp
  - getSymptomHistory(patientId, dateRange)
  - getLatestSymptoms(patientId) - for recommendation engine
- Add severity level tracking (MILD, MODERATE, SEVERE)
- Add unit tests

### Task 3.3: Appointment Model & Database Layer
- Create src/models/Appointment.ts
- Create src/repositories/AppointmentRepository.ts with:
  - create(appointmentData)
  - findById(appointmentId)
  - findByPatientId(patientId, filters)
  - findByDoctorId(doctorId, dateRange)
  - update(appointmentId, updateData)
  - delete(appointmentId)
- Add query builders for complex filters
- Add unit tests

### Task 3.4: Appointment Booking Logic
- Create src/services/appointmentService.ts with:
  - bookAppointment(patientId, doctorId, slotId, appointmentData)
  - Validate: doctor subscription ACTIVE, slot available, no duplicate bookings
  - Create appointment in SCHEDULED status
  - Decrement slot occupancy
  - Trigger confirmation emails
- Add transaction support for atomicity
- Add unit tests with concurrent booking scenarios

### Task 3.5: Appointment Confirmation Workflow
- Extend appointmentService with:
  - confirmAppointment(appointmentId) - doctor only
  - Update status SCHEDULED → CONFIRMED
  - Send patient notification
  - Allow confirmation within 24 hours of appointment
- Add email notification service call
- Add error handling for expired confirmations

### Task 3.6: Appointment Cancellation & Refunds
- Extend appointmentService with:
  - cancelAppointment(appointmentId, reason, cancelledBy)
  - Validate: > 24 hours before appointment
  - Release slot (increment occupancy)
  - Trigger refund if advance payment exists
  - Update status to CANCELLED
- Add reason logging for analytics
- Add refund logic (Task 4.3 dependency)

### Task 3.7: Appointment Status State Machine
- Create src/utils/appointmentStateMachine.ts with:
  - Valid transitions: SCHEDULED → CONFIRMED, CANCELLED, RESCHEDULED
  - CONFIRMED → COMPLETED, NO_SHOW, CANCELLED
  - Terminal states: COMPLETED, CANCELLED, NO_SHOW (immutable after 48h)
  - Update status method with validation
  - Require consultation notes for COMPLETED status
- Add unit tests for all transitions

### Task 3.8: Receipt Generation
- Create src/services/receiptService.ts with:
  - generateReceipt(appointmentId) - create Receipt record
  - getReceiptPDF(receiptId) - return PDF (use puppeteer/pdfkit)
  - emailReceipt(receiptId) - send to patient
  - Include: itemization, fees breakdown, transaction ID, tax calculation
- Add receipt number generation (format: REC-YYYY-MM-000001)
- Add error handling for PDF generation failures

### Task 3.9: Doctor System Integration (Webhook Sync)
- Create src/services/doctorSystemSyncService.ts with:
  - syncAppointmentToDoctorSystem(appointmentId)
  - formatPayload(appointment, patient, doctor)
  - callExternalAPI(endpoint, payload)
  - handleSyncError and queueForRetry
  - Maximum 3 retry attempts with exponential backoff
- Add logging for all sync attempts
- Add unit tests with mocked external API

### Task 3.10: Appointment Controllers & Routes
- Create src/controllers/appointmentController.ts with:
  - POST /api/appointments/book
  - GET /api/appointments/{appointmentId}
  - PUT /api/appointments/{appointmentId}/status
  - POST /api/appointments/{appointmentId}/cancel
  - GET /api/appointments/{appointmentId}/receipt
  - GET /api/patients/{patientId}/appointments (with pagination & filters)
  - GET /api/doctors/{doctorId}/appointments (with pagination & date range)
- Add authorization checks
- Add error handling

### Task 3.11: Appointment Integration Tests
- Write end-to-end tests for:
  - Complete booking flow (doctor setup → patient search → book → receive receipt)
  - Slot occupancy management with concurrent bookings
  - Cancellation with refund flow
  - Status transitions and state machine
  - Receipt generation and delivery
  - Doctor system sync with retries
- Target 75%+ coverage

### Task 3.12: Phase 3 Checkpoint
- Verify all appointment flows work end-to-end
- Test concurrent bookings don't oversell slots
- Test receipt generation and PDF delivery
- Test doctor system sync with mocked external API
- Document any issues and resolve

---

## PHASE 4: Payments & Recommendations

### Task 4.1: Payment Service & Repository
- Create src/services/paymentService.ts with:
  - createPayment(paymentData) - store payment record
  - getPaymentHistory(userId, filters)
  - getPaymentById(paymentId)
  - updatePaymentStatus(paymentId, status)
  - queryPaymentsByDateRange(startDate, endDate)
- Create src/repositories/PaymentRepository.ts
- Add unit tests

### Task 4.2: Payment Gateway Integration (Stripe/Razorpay)
- Create src/services/paymentGatewayService.ts with:
  - initializeGateway(apiKey) - load provider
  - createPaymentIntent(amount, currency, description)
  - processPayment(intent, paymentMethodId)
  - refundPayment(transactionId, amount)
  - tokenizePaymentMethod(methodData)
  - validatePaymentMethod(methodId)
- Support multiple payment methods: cards, wallets, bank transfers
- Add error handling for gateway timeouts and failures
- Add logging and monitoring

### Task 4.3: Subscription Payment Processing
- Create subscription payment controller with:
  - POST /api/payments/subscription
  - Calculate correct amount based on period (MONTHLY, QUARTERLY, ANNUAL)
  - Create payment intent via gateway
  - On success: update subscription status, generate invoice
  - On failure: queue retry (3 attempts, 24h intervals)
  - Send confirmation/failure email
- Add unit tests with mocked gateway

### Task 4.4: Platform Fee Calculation & Collection
- Create src/utils/feeCalculator.ts with:
  - calculatePlatformFee(appointmentType, baseAmount, feePercentage)
  - calculateTax(amount, locationState)
  - calculateTotal(consultationFee, platformFee, tax)
- Create fee collection on booking (or completion - configurable)
- Add refund calculation based on cancellation timing
- Add unit tests

### Task 4.5: Advance Appointment Payments
- Extend paymentService with:
  - processAdvancePayment(appointmentId, amount, paymentMethodId)
  - Charge before appointment confirmation
  - Calculate refund on cancellation:
    - 100% if >24h before appointment
    - 0% if <24h before appointment
  - Send receipt to patient
- Add transaction logging
- Add unit tests

### Task 4.6: Refund Processing
- Create refund endpoint POST /api/payments/refund with:
  - refundPayment(paymentId, refundAmount, reason)
  - Call payment gateway refund API
  - Update payment record status to REFUNDED
  - Send refund confirmation email
  - Handle failed refunds with retry queue
- Add unit tests

### Task 4.7: Invoice Generation & PDF
- Create src/services/invoiceService.ts with:
  - generateInvoice(paymentId) - create Invoice record
  - createInvoicePDF(invoice) - generate PDF with:
    - Invoice number, date, amount
    - Itemized charges (subscription/platform fee/advance payment)
    - Tax breakdown
    - Payment method
    - Terms
  - emailInvoice(invoiceId)
  - downloadInvoice(invoiceId) - return PDF file
- Add invoice number generation (INV-YYYY-MM-000001)
- Add error handling

### Task 4.8: Symptom-to-Specialization Mapping
- Create src/services/recommendationEngine.ts with:
  - mapSymptomsToSpecializations(symptomArray) - returns specialization matches with weights
  - Each symptom maps to multiple specializations with weights (primary 60%, secondary 40%)
  - Return ranked specialization list
- Seed database with common symptom mappings
- Add admin endpoints to manage mappings
- Add unit tests

### Task 4.9: Doctor Ranking Algorithm
- Extend recommendationEngine with:
  - scoreDoctor(doctorId, symptoms) - composite score 0-1
  - Factors: average rating (40%), review count (20%), experience (20%), response time (20%)
  - Minimum 3 reviews required for ranking
  - Weight recent reviews (< 90 days) 1.5x
  - Cap experience at 30 years, response time at 24 hours
  - Return score breakdown
- Create daily batch job to recalculate rankings
- Add unit tests

### Task 4.10: Doctor Recommendations Endpoint
- Create controllers/recommendationController.ts with:
  - POST /api/recommendations/doctors
  - Input: symptoms array, location, preferences (minRating, language, appointmentType)
  - Call recommendationEngine.mapSymptomsToSpecializations()
  - Get matching doctors with availability
  - Filter by subscription status (ACTIVE), available slots (next 30 days)
  - Apply filters: rating, language, location radius, appointment type
  - Sort by ranking score, distance, availability
  - Return max 20 results with ranking score
  - Pagination support
- Add unit tests with various filter combinations

### Task 4.11: Payment & Recommendation Integration Tests
- Write end-to-end tests for:
  - Complete subscription payment flow (success and retry)
  - Platform fee calculation and collection
  - Advance payment and refund scenarios
  - Doctor recommendations with complex filtering
  - Ranking algorithm with edge cases (0 reviews, all 1-star, etc.)
  - Invoice generation and PDF delivery
- Test payment retry queue and exponential backoff
- Test recommendation ranking stability

### Task 4.12: Phase 4 Checkpoint
- Verify all payment flows with mocked gateway
- Test subscription renewal process and invoicing
- Test doctor recommendations return correct doctors in correct order
- Test ranking algorithm handles edge cases
- Verify invoice PDFs generate correctly
- Document payment gateway configuration for production

---

## PHASE 5: Reviews & Ratings

### Task 5.1: Review Submission Service
- Create src/services/reviewService.ts with:
  - submitReview(patientId, doctorId, appointmentId, reviewData)
  - Validate: appointment completed, one review per appointment max, min 1hr after completion
  - Store review with status PENDING (not visible publicly yet)
  - Trigger admin notification for moderation
  - Return confirmation message
- Add profanity detection (basic filtering)
- Add unit tests

### Task 5.2: Review Moderation Workflow
- Create admin endpoints:
  - GET /api/admin/reviews?status=PENDING (list pending reviews)
  - PUT /api/admin/reviews/{reviewId}/approve (mark APPROVED, set visibility=PUBLIC)
  - PUT /api/admin/reviews/{reviewId}/reject (mark REJECTED, set reason, notify patient)
  - POST /api/reviews/{reviewId}/appeal (patient appeals rejection)
- Store approval/rejection reason and timestamp
- Send email notifications for approval/rejection
- Add appeal management (30-day window, one appeal per review)
- Add unit tests

### Task 5.3: Rating Aggregation Service
- Create src/utils/ratingCalculator.ts with:
  - calculateAverageRating(doctorId) - from APPROVED reviews only
  - Round to 1 decimal place
  - countReviews(doctorId)
  - getRatingBreakdown(doctorId) - count of 1-star, 2-star, etc.
  - getTrendData(doctorId) - ratings over last 30 days, 3 months, all-time
  - Determine trend direction: UP, DOWN, STABLE
- Add hourly aggregation job for all doctors
- Add on-demand aggregation trigger for manual updates
- Add unit tests

### Task 5.4: Review Listing & Filtering
- Create controllers/reviewController.ts with:
  - GET /api/doctors/{doctorId}/reviews (paginated, with sorting & filtering)
  - Pagination: page, pageSize (default 5, max 50)
  - Sorting: by date (DESC default), rating (DESC), helpful count
  - Filtering: minRating, maxRating, appointmentType
  - Return anonymous name for anonymous reviews
  - Include helpfulCount and notHelpfulCount
  - Return rating breakdown and trend data
- Add search text capability
- Add date range filtering
- Add unit tests

### Task 5.5: Helpful/Not Helpful Voting
- Extend reviewController with:
  - POST /api/reviews/{reviewId}/helpful (toggle helpful vote)
  - GET /api/reviews/{reviewId}/helpful-count (return counts)
  - Each user can vote once (can change vote)
  - Increment/decrement counts accordingly
  - Store user vote in separate table
- Add unit tests with vote toggle scenarios

### Task 5.6: Doctor Rating Display
- Create endpoints:
  - GET /api/doctors/{doctorId}/rating (return average rating, review count, category)
  - GET /api/doctors/{doctorId}/rating-trend (return trend arrays for charts)
  - GET /api/doctors/{doctorId}/rating-breakdown (return histogram data)
  - Category: Excellent (4.5-5.0), VeryGood (4.0-4.49), Good (3.0-3.99), Fair (2.0-2.99), Poor (0-1.99)
- Add caching with hourly TTL
- Add unit tests

### Task 5.7: Review Deletion & Moderation Tools
- Add admin endpoints:
  - DELETE /api/admin/reviews/{reviewId} (soft delete)
  - PUT /api/admin/reviews/{reviewId} (edit/moderate content)
  - GET /api/admin/reviews/flagged (reviews flagged for inappropriate content)
- Track deletion reason and timestamp
- Prevent patient from modifying review after 30 days
- Add unit tests

### Task 5.8: Integration Tests & Phase 5 Checkpoint
- Write end-to-end tests for:
  - Complete review flow (submit → moderation → approval → display)
  - Review rejection and appeal process
  - Rating aggregation accuracy
  - Review filtering and sorting with multiple criteria
  - Helpful/not helpful voting
  - Trend calculation (last 30 days, 3 months, all-time)
  - Doctor rating updates reflect in recommendations
- Test moderation workflow with timely email delivery
- Test concurrent review submissions and voting
- Verify PDFs, emails, and all notifications working
- Document the completed system

---

## DEPLOYMENT & MONITORING

### Task 6.1: API Documentation (Swagger/OpenAPI)
- Document all endpoints with:
  - Request/response schemas
  - Error codes
  - Authentication requirements
  - Rate limiting
- Generate interactive Swagger UI
- Host documentation at /api-docs

### Task 6.2: Logging & Monitoring
- Set up structured logging (Winston or Pino)
- Create dashboards for:
  - Error rates
  - API latency
  - Payment success rates
  - Appointment metrics
- Add alerts for critical issues (payment failures, doctor sync failures)

### Task 6.3: Database Backups & Recovery
- Set up automated daily database backups
- Test recovery procedures
- Document backup restoration process

### Task 6.4: Security Hardening
- Add rate limiting to all endpoints
- Add CORS configuration
- Add helmet security headers
- Add input validation and sanitization
- Add SQL injection prevention (parameterized queries)
- Add CSRF protection

### Task 6.5: Performance Optimization
- Add database query caching
- Add API response caching
- Add database indexing analysis and optimization
- Profile slow queries and optimize

---

## Task Execution Status

- [x] PHASE 1: Core Setup & Database (8 tasks)
- [x] PHASE 2: Authentication & Doctor Services (10 tasks)
- [x] PHASE 3: Patient Service & Appointments (12 tasks)
- [x] PHASE 4: Payments & Recommendations (12 tasks)
- [x] PHASE 5: Reviews & Ratings (8 tasks)
- [x] Deployment & Monitoring (5 tasks)

**Total: 55 Implementation Tasks**
