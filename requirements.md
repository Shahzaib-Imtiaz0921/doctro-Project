# Healthcare Platform - Requirements Specification

## Overview

The Healthcare Platform is a comprehensive web-based system designed to connect patients seeking medical consultations with qualified doctors. The platform facilitates appointment booking, payment processing, and doctor-patient interactions while maintaining multi-role access control. 

**System Purpose:**
- Enable patients to discover, connect with, and book appointments with qualified doctors
- Allow doctors to manage their availability, credentials, and patient interactions
- Process payments for both doctor subscriptions and patient platform fees
- Provide intelligent doctor recommendations based on patient symptoms and specialization matching
- Maintain a transparent review and rating system for doctor performance tracking

**Primary User Roles:**
- **Doctors:** Medical professionals who maintain profiles, manage time slots, and receive appointments
- **Patients:** Individuals seeking medical consultations with access to doctor search and booking
- **Admins:** System administrators who moderate reviews, verify credentials, and manage platform settings

**Key Business Model:**
- Subscription-based revenue from doctors (monthly/annual fees)
- Fee-per-appointment model from patients (platform transaction fees)
- Optional advance appointment payments
- Integrated payment processing with external gateways

---

## 1. Authentication Domain

### REQ-AUTH-1: Doctor Registration

**Feature:** Doctor account creation with medical credentials and verification.

**Description:** Enable doctors to register accounts with medical credentials including license verification and specialization selection.

**Acceptance Criteria:**

1. **Valid registration creates verified account**
   - **Given:** Doctor provides valid email, strong password, license number, and specialization
   - **When:** POST /api/auth/register/doctor with complete data
   - **Then:** Account created with PENDING_VERIFICATION status, verification email sent within 1 minute, temporary token returned

2. **Duplicate email rejection**
   - **Given:** Email already registered in system
   - **When:** POST /api/auth/register/doctor with duplicate email
   - **Then:** 409 Conflict error returned with message "Email already registered"

3. **Password validation enforcement**
   - **Given:** Doctor submits password without uppercase, number, or special character
   - **When:** POST /api/auth/register/doctor with weak password
   - **Then:** 400 Bad Request with validation error "Password must contain uppercase, lowercase, number, special character"

4. **Email verification completes registration**
   - **Given:** Doctor receives verification email with valid token
   - **When:** GET /api/auth/verify?token=<token>
   - **Then:** User status changes to ACTIVE, login becomes enabled, token expires after 24 hours

**Input Specification:**
```
POST /api/auth/register/doctor
{
  "email": "string (valid format, required)",
  "password": "string (min 8 chars, uppercase, lowercase, number, special char)",
  "firstName": "string (required)",
  "lastName": "string (required)",
  "medicalLicenseNumber": "string (unique, required)",
  "licenseIssueDate": "date (YYYY-MM-DD)",
  "specializations": ["array of specialization IDs (min 1)"],
  "clinicName": "string (required)",
  "clinicAddress": "string (required)",
  "clinicCity": "string (required)",
  "clinicState": "string (required)",
  "clinicZipCode": "string (required, format: #####)",
  "clinicPhoneNumber": "string (format: +1234567890)"
}
```

**Output Specification:**
```
{
  "success": true,
  "doctorId": "UUID",
  "email": "string",
  "status": "PENDING_VERIFICATION",
  "verificationToken": "temporary JWT (24hr expiry)",
  "message": "Verification email sent to {email}"
}
```

**Validation Rules:**
- Email must be unique across system (case-insensitive)
- Medical license number must be unique
- Password must be 8+ characters with uppercase, lowercase, digit, special character
- At least 1 specialization required
- Clinic address fields must not be empty
- Phone number format validation: +[country code][number]
- Email format: RFC 5322 compliant

**Edge Cases & Error Handling:**
- Duplicate registration attempt within 1 hour: Return 429 Too Many Requests
- Expired verification token (>24 hrs): Send new verification email
- Invalid license number format: 400 Bad Request with field-specific error
- Network timeout sending verification email: Queue for retry (3 attempts, exponential backoff)
- Database connection failure: Return 503 Service Unavailable

### REQ-AUTH-2: Patient Registration

**Feature:** Patient account creation with personal information and medical history.

**Description:** Enable patients to register with demographic data, medical history, and emergency contacts.

**Acceptance Criteria:**

1. **Valid patient registration creates account**
   - **Given:** Patient provides valid email, password, date of birth, phone, and emergency contact
   - **When:** POST /api/auth/register/patient with complete data
   - **Then:** Account created, verification email sent, temporary token returned, status PENDING_VERIFICATION

2. **Date of birth validation (must be past date)**
   - **Given:** Patient enters future date as date of birth
   - **When:** POST /api/auth/register/patient with future DOB
   - **Then:** 400 Bad Request error "Date of birth must be in the past"

3. **Emergency contact mandatory**
   - **Given:** Patient attempts registration without emergency contact
   - **When:** POST /api/auth/register/patient without emergencyContact
   - **Then:** 400 Bad Request error "Emergency contact is required"

4. **Phone number format validation**
   - **Given:** Patient enters invalid phone format
   - **When:** POST /api/auth/register/patient with "123" as phone
   - **Then:** 400 Bad Request error "Phone number must be valid format"

**Input Specification:**
```
POST /api/auth/register/patient
{
  "email": "string (valid format, unique, required)",
  "password": "string (min 8 chars, uppercase, lowercase, number, special char)",
  "firstName": "string (required)",
  "lastName": "string (required)",
  "dateOfBirth": "date (YYYY-MM-DD, must be past)",
  "gender": "enum (MALE, FEMALE, OTHER, required)",
  "phoneNumber": "string (format validation required)",
  "address": "string (required)",
  "city": "string (required)",
  "state": "string (required)",
  "zipCode": "string (format: #####)",
  "emergencyContact": "string (name, required)",
  "emergencyContactPhone": "string (valid phone format, required)",
  "allergies": ["array of strings (optional)"],
  "medicalConditions": ["array of strings (optional)"]
}
```

**Output Specification:**
```
{
  "success": true,
  "patientId": "UUID",
  "email": "string",
  "status": "PENDING_VERIFICATION",
  "verificationToken": "temporary JWT (24hr expiry)",
  "message": "Verification email sent"
}
```

**Validation Rules:**
- Email unique across system (case-insensitive)
- Date of birth must be valid past date (at least 13 years old)
- Gender must be one of: MALE, FEMALE, OTHER
- Phone format: +[country code][number] or (###) ###-####
- Emergency contact phone must be valid format
- All required fields must be non-empty strings
- Age derived from DOB must be 13+

**Edge Cases & Error Handling:**
- Minor attempting registration (age <13): Return 400 with "Must be at least 13 years old"
- Duplicate email registration: Return 409 Conflict
- Invalid email domain: Return 400 Bad Request
- Missing phone number but emergency contact provided: Accept (can add later)
- Extremely long allergy list (>100 items): Return 400 "Too many allergies listed"

### REQ-AUTH-3: User Login

**Feature:** Authenticate users and issue JWT tokens with role-based access control.

**Description:** Verify user credentials and generate secure JWT tokens for API access with role identification.

**Acceptance Criteria:**

1. **Valid credentials return JWT token with user role**
   - **Given:** Valid email and password from registered active user
   - **When:** POST /api/auth/login with email and password
   - **Then:** JWT token returned with 1-hour expiry, user ID, role (DOCTOR/PATIENT), status 200 OK

2. **Invalid credentials return 401 error**
   - **Given:** Incorrect password or non-existent email
   - **When:** POST /api/auth/login with invalid credentials
   - **Then:** 401 Unauthorized returned, no hint whether email or password wrong, attempt logged

3. **Inactive account prevented from login**
   - **Given:** Account exists but status is PENDING_VERIFICATION
   - **When:** POST /api/auth/login with unverified account credentials
   - **Then:** 403 Forbidden error "Please verify your email before logging in"

4. **Rate limiting after failed attempts**
   - **Given:** 5 failed login attempts from same IP in 15 minutes
   - **When:** 6th login attempt from same IP
   - **Then:** 429 Too Many Requests, account temporarily locked (15 minute cooldown)

**Input Specification:**
```
POST /api/auth/login
{
  "email": "string (valid format, required)",
  "password": "string (required)",
  "rememberMe": "boolean (optional, extends token to 7 days)"
}
```

**Output Specification - Success (200):**
```
{
  "success": true,
  "token": "JWT token (1hr expiry or 7 days if rememberMe)",
  "refreshToken": "JWT token (7 day expiry for refresh)",
  "userId": "UUID",
  "email": "string",
  "role": "DOCTOR or PATIENT",
  "name": "string",
  "expiresIn": 3600
}
```

**Output Specification - Error (401):**
```
{
  "success": false,
  "error": "Invalid credentials",
  "message": "Please check your email and password"
}
```

**Validation Rules:**
- Email must exist and be verified
- Password must match stored hash (bcrypt)
- Account status must be ACTIVE
- No concurrent login restrictions (user can login multiple times)
- Token must be signed with secret key
- Token payload must include userId, role, email

**Edge Cases & Error Handling:**
- Account locked (too many attempts): Return 423 Locked with "Account temporarily locked, try again after 15 minutes"
- Email not verified: Return 403 "Please verify email"
- Account deleted: Return 401 "Invalid credentials" (don't reveal deleted status)
- Database timeout: Return 503 Service Unavailable
- Concurrent identical login attempts: Allow both (distributed system consideration)
- Token generation failure: Return 500 Internal Server Error, log incident

### REQ-AUTH-4: Password Reset

**Feature:** Secure password recovery via email with token validation and complexity enforcement.

**Description:** Enable users to securely reset forgotten passwords through email verification and temporary access tokens.

**Acceptance Criteria:**

1. **Reset email sent for registered accounts**
   - **Given:** Valid registered email address
   - **When:** POST /api/auth/forgot-password with email
   - **Then:** Email sent within 1 minute with reset link, 200 OK returned (even if email doesn't exist for security)

2. **Reset token expires after 1 hour**
   - **Given:** Password reset token generated at 10:00 AM
   - **When:** Attempt to use token at 11:01 AM
   - **Then:** 400 Bad Request error "Reset link has expired, request new link"

3. **New password meets complexity requirements**
   - **Given:** User attempts to set password without uppercase letter
   - **When:** POST /api/auth/reset-password with new weak password
   - **Then:** 400 Bad Request "Password must contain uppercase, lowercase, number, special character"

4. **Password history prevents reuse**
   - **Given:** User previously used password "OldPass123!"
   - **When:** Attempt to reset password to "OldPass123!"
   - **Then:** 400 Bad Request "Cannot reuse any of your last 3 passwords"

**Input Specification:**
```
POST /api/auth/forgot-password
{
  "email": "string (valid format)"
}

POST /api/auth/reset-password
{
  "token": "string (from email link)",
  "newPassword": "string (min 8 chars, uppercase, lowercase, number, special)",
  "confirmPassword": "string (must match newPassword)"
}
```

**Output Specification - Forgot Password (200):**
```
{
  "success": true,
  "message": "If account exists, password reset link has been sent to email"
}
```

**Output Specification - Reset Password (200):**
```
{
  "success": true,
  "message": "Password successfully reset. You can now login with your new password"
}
```

**Validation Rules:**
- Reset token must be unique and cryptographically secure
- Token must expire exactly 1 hour after generation
- New password must not match current password
- New password must differ from last 3 passwords
- Password complexity: minimum 8 characters, uppercase, lowercase, digit, special character
- Confirm password must match new password exactly (case-sensitive)
- Only one valid reset token per email at a time

**Edge Cases & Error Handling:**
- Email not found: Return 200 OK with generic message (security best practice)
- Multiple reset requests same email: Previous token invalidated
- Token already used: Return 400 "Link invalid, request new password reset"
- Password reset while logged in: Invalidate all existing tokens for that user
- Reset token brute force attempt (10+ invalid tokens): Lock email for 24 hours
- Database error during reset: Return 503, queue retry in background
- User attempts to reuse one of last 3 passwords: Provide specific error with password age

## 2. Doctor Management Domain

### REQ-DOC-1: Doctor Profile Creation

**Feature:** Initialize comprehensive doctor profile with credentials and specializations.

**Description:** Create complete doctor profile with license verification, specialization selection, and clinic details after successful registration.

**Acceptance Criteria:**

1. **Complete profile saved with required medical fields**
   - **Given:** Doctor provides all required profile information
   - **When:** POST /api/doctors with complete profile data
   - **Then:** Profile created with all fields stored, status PENDING_VERIFICATION_INACTIVE, profile ID returned

2. **License verification initiated automatically**
   - **Given:** Doctor submits valid license number format
   - **When:** POST /api/doctors completes profile creation
   - **Then:** Verification task queued, verification email sent to admin, status becomes PENDING_VERIFICATION

3. **Profile defaults to INACTIVE until verification**
   - **Given:** Doctor profile created with pending verification
   - **When:** GET /api/doctors/{doctorId}
   - **Then:** Status shows INACTIVE, doctor cannot create appointments, cannot appear in recommendations

4. **Multiple specializations can be added**
   - **Given:** Doctor selects Cardiology and General Practice specializations
   - **When:** POST /api/doctors/{doctorId}/specializations with multiple specializations
   - **Then:** Both specializations stored, profile updated, no duplicates allowed

**Input Specification:**
```
POST /api/doctors
{
  "userId": "UUID (from registration, required)",
  "firstName": "string (required)",
  "lastName": "string (required)",
  "medicalLicenseNumber": "string (unique, required)",
  "licenseCountry": "enum (US, UK, CA, etc.)",
  "licenseIssueDate": "date (YYYY-MM-DD)",
  "specializations": ["array of specialization IDs (min 1, max 5)"],
  "clinicName": "string (required)",
  "clinicAddress": "string (street address)",
  "clinicCity": "string (required)",
  "clinicState": "string (required)",
  "clinicZipCode": "string (required)",
  "clinicPhoneNumber": "string (required)",
  "profilePhotoUrl": "string (optional, URL to uploaded photo)",
  "yearsOfExperience": "integer (required, >= 0)",
  "biography": "string (max 2000 characters)"
}
```

**Output Specification:**
```
{
  "success": true,
  "doctorId": "UUID",
  "status": "PENDING_VERIFICATION_INACTIVE",
  "licenseVerificationStatus": "PENDING",
  "specializations": ["array of specialization objects"],
  "averageRating": 0,
  "totalReviews": 0,
  "message": "Profile created. Verification pending approval."
}
```

**Validation Rules:**
- Medical license number must be unique within system
- License number format must be valid for license country
- Years of experience must be non-negative integer
- At least 1 specialization required, maximum 5
- Clinic name, address, city, state, zip must not be empty
- Phone number must be valid format
- Biography maximum 2000 characters
- Specializations must be from active specialization list
- No duplicate specializations for same doctor

**Edge Cases & Error Handling:**
- Duplicate license number: Return 409 Conflict "License already registered"
- Invalid specialization ID: Return 400 "Specialization not found"
- Years of experience negative: Return 400 "Experience cannot be negative"
- Biography exceeds limit: Return 400 "Biography cannot exceed 2000 characters"
- Missing required fields: Return 400 with field-specific errors
- Concurrent profile creation attempts: First one succeeds, second gets 409 Conflict
- Verification task failure: Log error, manually queue for retry
- Storage failure for photo URL: Store without photo, return 207 Partial Success

### REQ-DOC-2: Doctor Profile Update

**Feature:** Modify doctor information and specializations with license re-verification.

**Description:** Enable doctors to update profile information, manage specializations, and handle license changes with appropriate verification.

**Acceptance Criteria:**

1. **Doctors can update own profile fields**
   - **Given:** Doctor with ACTIVE profile attempts to update biography
   - **When:** PUT /api/doctors/{doctorId} with updated biography
   - **Then:** Field updated, change logged with timestamp, updated profile returned

2. **License changes trigger re-verification**
   - **Given:** Doctor updates medical license number
   - **When:** PUT /api/doctors/{doctorId} with new medicalLicenseNumber
   - **Then:** New license queued for verification, status changes to PENDING_VERIFICATION, admin notified

3. **Changes are atomic (all or nothing)**
   - **Given:** Update request with 5 field changes where 1 is invalid
   - **When:** PUT /api/doctors/{doctorId} with mixed valid/invalid data
   - **Then:** No changes applied, 400 Bad Request with validation errors, data remains unchanged

4. **Audit trail recorded for compliance**
   - **Given:** Doctor profile update completes successfully
   - **When:** GET /api/doctors/{doctorId}/audit-log
   - **Then:** Update logged with old values, new values, timestamp, user ID, change reason

**Input Specification:**
```
PUT /api/doctors/{doctorId}
{
  "firstName": "string (optional)",
  "lastName": "string (optional)",
  "medicalLicenseNumber": "string (optional, triggers re-verification)",
  "biography": "string (optional, max 2000 chars)",
  "clinicName": "string (optional)",
  "clinicAddress": "string (optional)",
  "clinicCity": "string (optional)",
  "clinicState": "string (optional)",
  "clinicZipCode": "string (optional)",
  "clinicPhoneNumber": "string (optional)",
  "profilePhotoUrl": "string (optional)",
  "yearsOfExperience": "integer (optional, >= 0)"
}
```

**Output Specification:**
```
{
  "success": true,
  "doctorId": "UUID",
  "updatedFields": ["field1", "field2", ...],
  "licenseVerificationStatus": "PENDING or VERIFIED",
  "profile": { updated doctor object }
}
```

**Validation Rules:**
- Email and medicalLicenseNumber cannot be changed via this endpoint (separate endpoints for these)
- New license must be unique if changed
- Biography max 2000 characters
- Phone number must be valid format
- All provided fields must pass individual validation before transaction
- Partial updates allowed (only provided fields updated)
- Doctor must be authenticated and own the profile

**Edge Cases & Error Handling:**
- Unauthorized user attempts to update other doctor: Return 403 Forbidden
- Duplicate new license number: Return 409 "License already in use"
- Update during account deletion: Return 410 Gone
- Concurrent update requests: Last write wins, previous update overwritten
- Invalid new license format: Return 400 with specific field error
- Database transaction timeout: Rollback all changes, return 503
- Photo URL update to invalid URL: Return 400 "Invalid image URL"

### REQ-DOC-3: Time Slot Management

**Feature:** Configure availability slots for patient appointments with capacity management.

**Description:** Enable doctors to create, modify, and manage recurring weekly time slots for patient bookings with occupancy tracking.

**Acceptance Criteria:**

1. **Doctors create recurring weekly slots**
   - **Given:** Doctor creates slot for Monday 9 AM - 5 PM with 30-minute intervals
   - **When:** POST /api/doctors/{doctorId}/slots with recurring configuration
   - **Then:** Weekly recurring slots created for next 12 weeks, each slot individually bookable

2. **Slots show available capacity per time**
   - **Given:** Slot configured for max 2 patients, 1 already booked
   - **When:** GET /api/doctors/{doctorId}/slots for that date
   - **Then:** Slot returned with occupancy 1/2, marked as "Limited Availability"

3. **Slots can be disabled/enabled**
   - **Given:** Active slot exists for tomorrow
   - **When:** PUT /api/doctors/{doctorId}/slots/{slotId} with isActive=false
   - **Then:** Slot disabled, new bookings rejected, existing bookings unchanged, status updated

4. **End time must be after start time**
   - **Given:** Doctor attempts to create slot 2 PM - 1 PM
   - **When:** POST /api/doctors/{doctorId}/slots with startTime > endTime
   - **Then:** 400 Bad Request "End time must be after start time"

**Input Specification:**
```
POST /api/doctors/{doctorId}/slots
{
  "dayOfWeek": "enum (MONDAY-SUNDAY, required)",
  "startTime": "time (HH:MM format, 24-hour, required)",
  "endTime": "time (HH:MM format, must be > startTime)",
  "slotDurationMinutes": "enum (15, 30, 45, 60, required)",
  "maxPatientsPerSlot": "integer (default 1, min 1, max 5)",
  "isRecurring": "boolean (default true)",
  "recurringEndDate": "date (YYYY-MM-DD, optional if isRecurring)",
  "notes": "string (optional, e.g., 'Lunch break 1-2PM')"
}

PUT /api/doctors/{doctorId}/slots/{slotId}
{
  "isActive": "boolean (optional)",
  "maxPatientsPerSlot": "integer (optional)",
  "startTime": "time (optional, for one-off changes)",
  "endTime": "time (optional)"
}
```

**Output Specification:**
```
{
  "success": true,
  "slotsCreated": 24,
  "slots": [
    {
      "slotId": "UUID",
      "dayOfWeek": "MONDAY",
      "startTime": "09:00",
      "endTime": "09:30",
      "occupancy": 0,
      "maxCapacity": 1,
      "status": "AVAILABLE",
      "isActive": true
    }
  ]
}
```

**Validation Rules:**
- Start time must be within business hours (6 AM - 10 PM typical)
- End time must be after start time
- Slot duration must be 15, 30, 45, or 60 minutes
- Duration must divide evenly into time range (e.g., 30-min slots in 2-hour range)
- Max patients per slot minimum 1, maximum 5
- Recurring slots must have end date within 1 year
- Cannot create slots in the past
- Overlapping slots for same doctor allowed (e.g., different slot capacities)

**Edge Cases & Error Handling:**
- Creating slots spanning midnight: Return 400 "Slots cannot span across days"
- Recurring slots with date in past: Return 400 "Recurring end date must be in future"
- Slot duration doesn't divide time range evenly: Return 400 with calculation details
- Creating 1000+ slots at once: Return 413 Payload Too Large
- Doctor subscription inactive: Prevent slot creation, return 403
- Concurrent slot creation for same time: Allow both, return 200 OK
- Slots exist for date, attempt to create overlap: Allow, return 200 (system permits)
- Delete active slots with bookings: Prevent, return 409 "Cannot delete slots with bookings"

### REQ-DOC-4: Subscription Management

**Feature:** Track doctor subscription status and manage renewals with notifications.

**Description:** Monitor doctor subscription lifecycle, display renewal information, and prevent service access for expired subscriptions.

**Acceptance Criteria:**

1. **Subscription status visible with all states**
   - **Given:** Doctor with active subscription
   - **When:** GET /api/doctors/{doctorId}/subscription
   - **Then:** Returns status ACTIVE, subscription end date, billing period, next billing date

2. **Renewal date displayed 30 days before expiry**
   - **Given:** Subscription expires on January 15
   - **When:** System checks on December 16
   - **Then:** Doctor receives notification email "Subscription expires in 30 days"

3. **Expired subscriptions prevent appointment creation**
   - **Given:** Doctor subscription expired yesterday
   - **When:** POST /api/appointments/book with expired doctor
   - **Then:** 403 Forbidden error "Doctor subscription expired, cannot book appointments"

4. **Doctors notified 7 days before expiration**
   - **Given:** Subscription expires January 15
   - **When:** System runs nightly job on January 8
   - **Then:** Email sent with renewal link, in-app notification created, SMS optional

**Input Specification:**
```
GET /api/doctors/{doctorId}/subscription

POST /api/doctors/{doctorId}/subscription/renew
{
  "period": "enum (MONTHLY, QUARTERLY, ANNUAL)",
  "paymentMethodId": "UUID (optional, use default if not provided)"
}
```

**Output Specification:**
```
{
  "success": true,
  "subscription": {
    "subscriptionId": "UUID",
    "status": "ACTIVE or INACTIVE or EXPIRED",
    "startDate": "2024-01-15",
    "endDate": "2024-04-15",
    "billingPeriod": "MONTHLY or ANNUAL",
    "nextBillingDate": "2024-02-15",
    "amount": 99.99,
    "currency": "USD",
    "autoRenewal": true,
    "daysUntilExpiry": 30
  }
}
```

**Validation Rules:**
- Subscription status must be one of: ACTIVE, INACTIVE, EXPIRED, PENDING_RENEWAL
- End date must be after start date
- Billing period must be MONTHLY, QUARTERLY, or ANNUAL
- Days until expiry calculated correctly (current date vs end date)
- Only ACTIVE subscriptions allow appointment creation
- Auto-renewal can be enabled/disabled by doctor

**Edge Cases & Error Handling:**
- Subscription already renewed for upcoming period: Return 409 "Subscription already renewed"
- Attempt to renew expired subscription >90 days old: Require manual admin intervention
- Payment fails during auto-renewal: Mark as EXPIRED, send retry notifications (3 attempts)
- Subscription in trial period (no payment taken): Allow full functionality
- Doctor attempts to book appointment at 11:59 PM before expiry at midnight: Allow
- Subscription exactly expiring at moment of booking: Return 403 "Subscription expired"
- Multiple concurrent renewal requests: First succeeds, others return 409
- Renewal during maintenance window: Queue for processing after maintenance

## 3. Patient Management Domain

### REQ-PAT-1: Patient Profile Creation

**Feature:** Register patient with medical history, demographics, and emergency contacts.

**Description:** Enable patients to complete profile setup after registration with comprehensive medical information for doctor reference.

**Acceptance Criteria:**

1. **Profile created with all demographic data**
   - **Given:** Patient completes profile with all required information
   - **When:** POST /api/patients/{patientId}/profile with complete data
   - **Then:** Profile created with ACTIVE status, all fields stored, profile ID returned

2. **Medical conditions and allergies stored**
   - **Given:** Patient lists Diabetes, Hypertension, and allergies Peanuts, Penicillin
   - **When:** POST /api/patients/{patientId}/profile with conditions and allergies arrays
   - **Then:** Arrays stored as-is, searchable by doctors during appointments

3. **Emergency contact validated**
   - **Given:** Patient provides emergency contact name and phone
   - **When:** POST /api/patients/{patientId}/profile with emergency contact
   - **Then:** Contact stored, phone validated, contact name required (non-empty)

4. **Phone number format verified**
   - **Given:** Patient enters phone as "555-1234"
   - **When:** POST /api/patients/{patientId}/profile with invalid phone format
   - **Then:** 400 Bad Request "Phone must be valid format (+1 (555) 123-4567)"

**Input Specification:**
```
POST /api/patients/{patientId}/profile
{
  "firstName": "string (required)",
  "lastName": "string (required)",
  "dateOfBirth": "date (YYYY-MM-DD, must be past, required)",
  "gender": "enum (MALE, FEMALE, OTHER, required)",
  "phoneNumber": "string (required, valid format)",
  "address": "string (required)",
  "city": "string (required)",
  "state": "string (required)",
  "zipCode": "string (required, format #####)",
  "allergies": ["array of strings (max 100 items)"],
  "medicalConditions": ["array of strings (max 100 items)"],
  "emergencyContact": "string (name, required)",
  "emergencyContactPhone": "string (required, valid format)",
  "preferredLanguage": "string (optional, en, es, fr, etc.)",
  "profilePhotoUrl": "string (optional)"
}
```

**Output Specification:**
```
{
  "success": true,
  "patientId": "UUID",
  "status": "ACTIVE",
  "profile": { patient profile object }
}
```

**Validation Rules:**
- Date of birth must be valid past date, minimum age 13
- Gender must be MALE, FEMALE, or OTHER
- Phone format: +1 (555) 123-4567 or +1-555-123-4567 or 555-123-4567
- Address, city, state, zip must not be empty
- Emergency contact name and phone required
- Allergies and medical conditions max 100 items each
- No duplicate conditions or allergies
- Preferred language from supported list

**Edge Cases & Error Handling:**
- Future date of birth: Return 400 "Date of birth must be in past"
- Age under 13: Return 400 "Must be at least 13 years old"
- Emergency contact phone invalid: Return 400 with phone validation error
- Profile already exists: Return 409 "Patient profile already created"
- Very long allergy list (150+ items): Return 400 "Maximum 100 conditions/allergies"
- Database connection failure: Return 503 Service Unavailable
- Concurrent profile creation: First succeeds, second gets 409

### REQ-PAT-2: Medical History Tracking

**Feature:** Record and manage patient medical information with version history.

**Description:** Maintain comprehensive medical history accessible to doctors during consultations with audit trail for compliance.

**Acceptance Criteria:**

1. **Conditions and allergies stored as arrays**
   - **Given:** Patient updates medical conditions to include new condition
   - **When:** PUT /api/patients/{patientId}/medical-history with updated conditions
   - **Then:** New array stored, previous version retained in audit log, timestamp recorded

2. **History searchable by doctor during appointment**
   - **Given:** Doctor viewing appointment with patient
   - **When:** GET /api/patients/{patientId}/medical-history during appointment
   - **Then:** All conditions and allergies returned, searchable format, formatted clearly

3. **Updates maintain timestamp**
   - **Given:** Medical history updated on Jan 15, 2024 at 10:30 AM
   - **When:** GET /api/patients/{patientId}/medical-history/audit-log
   - **Then:** Timestamp shows 2024-01-15T10:30:00Z, previous value shown, update reason logged

4. **Sensitive data encrypted at rest**
   - **Given:** Medical conditions stored in database
   - **When:** Database backup examined
   - **Then:** Medical data encrypted (AES-256), not readable without decryption key

**Input Specification:**
```
PUT /api/patients/{patientId}/medical-history
{
  "medicalConditions": ["array of condition strings"],
  "allergies": ["array of allergy strings"],
  "updateReason": "string (optional, for audit trail)"
}

GET /api/patients/{patientId}/medical-history
GET /api/patients/{patientId}/medical-history/audit-log
```

**Output Specification:**
```
{
  "success": true,
  "medicalHistory": {
    "conditions": ["Diabetes", "Hypertension"],
    "allergies": ["Peanuts", "Penicillin"],
    "lastUpdated": "2024-01-15T10:30:00Z",
    "updatedBy": "PATIENT or DOCTOR",
    "previousVersions": []
  }
}
```

**Validation Rules:**
- Conditions and allergies max 100 items each
- No duplicate entries in arrays
- Strings max 100 characters each
- Update reason max 500 characters
- Only patient and authorized doctors can view
- Encrypted field must remain encrypted in database
- Audit log retained for minimum 7 years

**Edge Cases & Error Handling:**
- Patient removes all medical conditions: Allow, return empty array
- Duplicate allergies in update: Return 400 "Duplicate allergy found"
- Update with extremely long condition name (1000 chars): Return 400 "Condition exceeds max length"
- Unauthorized access attempt: Return 403 Forbidden
- Database encryption key unavailable: Return 503 "Cannot access medical history"
- Concurrent updates: Last write wins with version control
- Very large medical history (500+ conditions): Return 207 Partial Success with warning

### REQ-PAT-3: Symptom Recording

**Feature:** Capture patient-reported symptoms for doctor recommendations and appointment context.

**Description:** Record symptoms with severity levels for symptom-to-doctor matching algorithm and appointment preparation.

**Acceptance Criteria:**

1. **Symptoms from questionnaire stored for each patient**
   - **Given:** Patient completes symptom questionnaire selecting Headache, Fever, Nausea
   - **When:** POST /api/patients/{patientId}/symptoms with symptom array
   - **Then:** Symptoms stored with timestamp, linked to patient, searchable by doctor

2. **Severity level assigned (MILD, MODERATE, SEVERE)**
   - **Given:** Patient rates Fever as MODERATE severity
   - **When:** POST /api/patients/{patientId}/symptoms with severity enum
   - **Then:** Severity stored for each symptom, used in ranking algorithm

3. **Symptoms linked to appointments**
   - **Given:** Patient books appointment after recording symptoms
   - **When:** POST /api/appointments/book
   - **Then:** Current symptoms automatically linked to appointment, searchable in appointment details

4. **Historical symptoms searchable**
   - **Given:** Patient had recorded symptoms 2 months ago
   - **When:** GET /api/patients/{patientId}/symptoms/history?dateFrom=&dateTo=
   - **Then:** All symptoms with dates returned, sortable by date, searchable by symptom name

**Input Specification:**
```
POST /api/patients/{patientId}/symptoms
{
  "symptoms": [
    {
      "symptomId": "UUID",
      "severity": "enum (MILD, MODERATE, SEVERE, required)",
      "duration": "string (optional, e.g., '3 days', '1 week')"
    }
  ],
  "recordedAt": "date (optional, defaults to current time)"
}

GET /api/patients/{patientId}/symptoms/history
  Parameters: dateFrom (optional), dateTo (optional), limit (default 50)
```

**Output Specification:**
```
{
  "success": true,
  "symptoms": [
    {
      "symptomId": "UUID",
      "name": "Headache",
      "severity": "MODERATE",
      "duration": "3 days",
      "recordedAt": "2024-01-15T10:00:00Z",
      "linkedAppointments": []
    }
  ]
}
```

**Validation Rules:**
- Symptom ID must exist in system
- Severity must be MILD, MODERATE, or SEVERE
- Duration max 50 characters
- Recorded date must not be in future
- Max 20 symptoms per recording session
- Only valid symptom IDs from active symptoms list

**Edge Cases & Error Handling:**
- Invalid symptom ID: Return 400 "Symptom not found"
- Invalid severity enum: Return 400 "Severity must be MILD, MODERATE, or SEVERE"
- Duplicate symptom in same recording: Return 400 "Duplicate symptom"
- Recording symptoms 1 year old with past date: Allow, timestamp as provided
- 100+ symptom recordings: Paginate, return only recent 50
- Concurrent symptom updates: Last write wins
- Database failure storing symptoms: Return 503, queue for retry

### REQ-PAT-4: Appointment History

**Feature:** Display patient's past and upcoming appointments with detailed tracking.

**Description:** Maintain comprehensive appointment history accessible to patients with filtering and sorting capabilities.

**Acceptance Criteria:**

1. **Appointments paginated (10 per page)**
   - **Given:** Patient with 35 appointments
   - **When:** GET /api/patients/{patientId}/appointments?page=1
   - **Then:** First 10 appointments returned, totalCount=35, hasNextPage=true

2. **Sortable by date ascending/descending**
   - **Given:** Patient views appointment history
   - **When:** GET /api/patients/{patientId}/appointments?sortBy=date&order=desc
   - **Then:** Appointments sorted with newest first, oldest last

3. **Filter by status (COMPLETED, CANCELLED, SCHEDULED)**
   - **Given:** Patient filters for only COMPLETED appointments
   - **When:** GET /api/patients/{patientId}/appointments?status=COMPLETED
   - **Then:** Only appointments with COMPLETED status returned, count accurate

4. **Completion details visible after appointment**
   - **Given:** Appointment status COMPLETED with consultation notes
   - **When:** GET /api/appointments/{appointmentId}
   - **Then:** Consultation notes displayed, treatment recommendations shown, follow-up instructions included

**Input Specification:**
```
GET /api/patients/{patientId}/appointments
  Query Parameters:
  - page: integer (default 1)
  - pageSize: integer (default 10, max 50)
  - status: enum (SCHEDULED, COMPLETED, CANCELLED, NO_SHOW, RESCHEDULED)
  - sortBy: enum (date, doctorName, status)
  - order: enum (asc, desc, default asc)
  - dateFrom: date (YYYY-MM-DD, optional)
  - dateTo: date (YYYY-MM-DD, optional)
```

**Output Specification:**
```
{
  "success": true,
  "appointments": [
    {
      "appointmentId": "UUID",
      "doctorId": "UUID",
      "doctorName": "string",
      "appointmentDateTime": "2024-01-15T10:00:00Z",
      "duration": 30,
      "status": "COMPLETED",
      "appointmentType": "IN_PERSON or VIDEO_CONSULTATION",
      "symptoms": ["array of strings"],
      "consultationNotes": "string (if completed)",
      "recommendedTreatment": "string (if completed)",
      "receipt": { receipt object }
    }
  ],
  "pagination": {
    "page": 1,
    "pageSize": 10,
    "totalCount": 35,
    "totalPages": 4,
    "hasNextPage": true,
    "hasPreviousPage": false
  }
}
```

**Validation Rules:**
- Page number must be positive integer
- Page size min 1, max 50
- Status filter must be valid enum
- Sort field must be valid (date, doctorName, status)
- Order must be asc or desc
- Date range must have dateTo >= dateFrom if both provided
- Only patient's own appointments returned (verified by authentication)

**Edge Cases & Error Handling:**
- Page number exceeds total pages: Return empty array with pagination info
- Invalid status filter: Return 400 "Invalid status filter"
- Page size 0: Return 400 "Page size must be between 1 and 50"
- Unauthorized access to other patient's history: Return 403 Forbidden
- Date range too large (>2 years): Return 400 "Date range cannot exceed 2 years"
- Deleted appointments: Exclude from history (soft delete)
- Very large patient history (10000+ appointments): Enforce pagination strictly
- Concurrent deletion during query: Handle gracefully, return available appointments

## 4. Appointment Management Domain

### REQ-APT-1: Appointment Booking

**Feature:** Create appointment with complete validation and capacity management.

**Description:** Enable patient-doctor appointment booking with real-time slot availability verification and dual confirmation.

**Acceptance Criteria:**

1. **Booking creates appointment in SCHEDULED status**
   - **Given:** Patient selects available doctor slot for tomorrow
   - **When:** POST /api/appointments/book with valid doctor, patient, slot
   - **Then:** Appointment created with SCHEDULED status, appointment ID returned, both parties notified via email

2. **Slot occupancy decremented immediately**
   - **Given:** Slot has capacity for 2 patients, 1 already booked
   - **When:** Second patient books same slot
   - **Then:** Occupancy becomes 2/2, remaining availability shows 0, slot marked FULL

3. **Duplicate bookings prevented**
   - **Given:** Patient already has appointment with doctor tomorrow
   - **When:** Patient attempts to book another appointment same doctor same time
   - **Then:** 409 Conflict error "Only one appointment per doctor per time slot"

4. **Confirmation email sent to both parties**
   - **Given:** Appointment successfully booked
   - **When:** Booking transaction completes
   - **Then:** Email sent to patient with appointment details, email sent to doctor with patient info, both within 2 seconds

**Input Specification:**
```
POST /api/appointments/book
{
  "patientId": "UUID (required)",
  "doctorId": "UUID (required)",
  "slotId": "UUID (required)",
  "appointmentType": "enum (IN_PERSON, VIDEO_CONSULTATION, PHONE_CONSULTATION, required)",
  "symptoms": ["array of symptom strings (optional)"],
  "questionnaire": {
    "previousTreatment": "string (optional)",
    "currentMedications": "string (optional)",
    "additionalNotes": "string (optional, max 1000 chars)"
  }
}
```

**Output Specification:**
```
{
  "success": true,
  "appointmentId": "UUID",
  "status": "SCHEDULED",
  "appointmentDateTime": "2024-01-16T10:00:00Z",
  "duration": 30,
  "doctorName": "string",
  "patientName": "string",
  "appointmentType": "IN_PERSON",
  "confirmationNumber": "string",
  "receipt": { receipt object },
  "message": "Appointment booked successfully"
}
```

**Validation Rules:**
- Patient and doctor must both have ACTIVE status
- Doctor subscription must be ACTIVE
- Slot must be AVAILABLE and not full
- Appointment datetime must be in future (at least 1 hour from now)
- No concurrent appointments for same patient
- Appointment type must be supported
- Questionnaire fields max 1000 characters each
- Symptoms array max 20 items

**Edge Cases & Error Handling:**
- Past appointment booking attempt: Return 400 "Cannot book appointments in the past"
- Doctor subscription expires during booking process: Return 403 "Doctor subscription expired"
- Slot becomes full between validation and booking: Return 409 "Slot is now full"
- Patient or doctor account deleted between request and booking: Return 410 Gone
- Booking during payment processing: Create appointment first, capture payment after
- Payment required but fails: Cancel appointment, return payment error
- Concurrent bookings same slot: First succeeds, second fails with 409
- Network timeout during email: Appointment created, emails queued for retry
- Video consultation URL generation fails: Allow booking, URL generated later

### REQ-APT-2: Appointment Confirmation

**Feature:** Doctor confirms appointment readiness with patient notification.

**Description:** Allow doctors to confirm SCHEDULED appointments before completion with mandatory patient notification.

**Acceptance Criteria:**

1. **Doctor can confirm SCHEDULED appointments**
   - **Given:** Appointment in SCHEDULED status
   - **When:** PUT /api/appointments/{appointmentId}/status with status=CONFIRMED
   - **Then:** Status updates to CONFIRMED, timestamp recorded, confirmation complete

2. **Status updates to CONFIRMED**
   - **Given:** Appointment confirmation initiated
   - **When:** PUT /api/appointments/{appointmentId}/status?newStatus=CONFIRMED
   - **Then:** Status field changes to CONFIRMED, updated field shows current timestamp

3. **Patient notified via email/SMS**
   - **Given:** Appointment confirmed by doctor
   - **When:** Confirmation completes
   - **Then:** Email sent to patient within 1 second, SMS optional, notification includes appointment details

4. **Confirmation within 24 hours of appointment**
   - **Given:** Appointment at 2024-01-16 10:00 AM
   - **When:** Doctor confirms at 2024-01-15 9:00 AM (within 24 hours)
   - **Then:** Confirmation allowed, patient notified with 25+ hours notice

**Input Specification:**
```
PUT /api/appointments/{appointmentId}/status
{
  "newStatus": "enum (CONFIRMED, required)",
  "notes": "string (optional, internal notes)",
  "sendReminder": "boolean (default true, triggers patient reminder)"
}

GET /api/appointments/{appointmentId}/confirmation-deadline
```

**Output Specification:**
```
{
  "success": true,
  "appointmentId": "UUID",
  "status": "CONFIRMED",
  "confirmedAt": "2024-01-15T14:30:00Z",
  "confirmedBy": "doctorId",
  "message": "Appointment confirmed, patient notified"
}
```

**Validation Rules:**
- Current appointment status must be SCHEDULED
- Doctor must own the appointment (authorization check)
- Confirmation within 24 hours of appointment datetime
- Only doctors can confirm appointments
- Notes max 500 characters
- Cannot confirm past appointments

**Edge Cases & Error Handling:**
- Confirm appointment within 1 hour of start time: Allow, return 201 Created with warning
- Appointment already confirmed: Return 409 "Appointment already confirmed"
- Appointment cancelled: Return 410 "Cannot confirm cancelled appointment"
- Doctor subscription expired: Return 403 "Doctor subscription expired"
- Patient deleted before confirmation: Log event, still allow confirmation
- Email sending fails: Confirmation succeeds, email queued for retry (3 attempts)
- Attempt to confirm after appointment completed: Return 410 "Appointment already completed"
- Unauthorized doctor attempts to confirm: Return 403 Forbidden

### REQ-APT-3: Appointment Cancellation

**Feature:** Enable cancellation with refund and notification management.

**Description:** Allow patients and doctors to cancel appointments with automatic refunds and reschedule options.

**Acceptance Criteria:**

1. **Cancellations allowed > 24 hours before appointment**
   - **Given:** Appointment scheduled 48 hours from now
   - **When:** POST /api/appointments/{appointmentId}/cancel
   - **Then:** Cancellation succeeds, status = CANCELLED, refund initiated

2. **Reason captured for analytics**
   - **Given:** Patient cancels with reason "Doctor not available"
   - **When:** POST /api/appointments/{appointmentId}/cancel with reason
   - **Then:** Reason stored in appointment record, logged for analytics, included in audit trail

3. **Slot capacity restored**
   - **Given:** Slot previously full (2/2 capacity)
   - **When:** Appointment cancelled, slot released
   - **Then:** Slot capacity decrements to 1/2, becomes available again

4. **Refund initiated for advance payments**
   - **Given:** Patient paid advance fee of $50 for appointment
   - **When:** Appointment cancelled 48 hours before
   - **Then:** Refund of $50 processed, refund confirmation sent, transaction recorded

**Input Specification:**
```
POST /api/appointments/{appointmentId}/cancel
{
  "reason": "enum (DOCTOR_REQUEST, PATIENT_REQUEST, EMERGENCY, RESCHEDULING, OTHER)",
  "details": "string (optional, max 500 chars)",
  "cancelledBy": "enum (PATIENT, DOCTOR)"
}

GET /api/appointments/{appointmentId}/cancellation-policy
```

**Output Specification:**
```
{
  "success": true,
  "appointmentId": "UUID",
  "status": "CANCELLED",
  "cancelledAt": "2024-01-15T10:00:00Z",
  "cancelledBy": "PATIENT or DOCTOR",
  "refund": {
    "amount": 50.00,
    "status": "INITIATED or PROCESSED",
    "estimatedDays": 3
  },
  "message": "Appointment cancelled, refund initiated"
}
```

**Validation Rules:**
- Cancellation allowed only if appointment > 24 hours away
- Reason must be from enum list
- Details max 500 characters
- Patient or doctor can cancel (authorization check)
- Cannot cancel already cancelled appointments
- Refund calculation: 100% if >24h before, 0% if <24h before
- Status must change to CANCELLED atomically

**Edge Cases & Error Handling:**
- Cancel within 1 hour of appointment: Return 400 "Cancellation window closed (< 24 hours)"
- Cancel appointment already completed: Return 410 "Cannot cancel completed appointment"
- Refund processing fails: Cancel appointment anyway, queue refund for manual retry
- Appointment deleted between request and cancellation: Return 410 Gone
- Concurrent cancellation attempts: First succeeds, second gets 409 Conflict
- Doctor cancels, patient had questions: Send alternative doctor recommendations
- Full refund but patient still wants appointment: Offer reschedule with same doctor
- Slot becomes unavailable after cancellation: Handle gracefully, slot still released
- Cancel during payment processing: Queue for processing after payment completes

### REQ-APT-4: Appointment Status Updates

**Feature:** Track appointment lifecycle with status workflow validation.

**Description:** Manage appointment progression through valid status transitions with immutability rules for completed appointments.

**Acceptance Criteria:**

1. **Status transitions follow valid workflow**
   - **Given:** Appointment in SCHEDULED status
   - **When:** Transition to COMPLETED skipping CONFIRMED
   - **Then:** 400 Bad Request "Invalid status transition, must go through CONFIRMED"

2. **COMPLETED status requires consultation notes**
   - **Given:** Doctor marks appointment COMPLETED
   - **When:** PUT /api/appointments/{appointmentId}/status?newStatus=COMPLETED without consultationNotes
   - **Then:** 400 Bad Request "Consultation notes required for completed appointments"

3. **NO_SHOW recorded by doctor**
   - **Given:** Appointment was scheduled but patient didn't show
   - **When:** PUT /api/appointments/{appointmentId}/status?newStatus=NO_SHOW
   - **Then:** Status updates to NO_SHOW, timestamp recorded, patient notified, no refund

4. **Final status immutable after 48 hours**
   - **Given:** Appointment completed 3 days ago (status COMPLETED)
   - **When:** Attempt PUT /api/appointments/{appointmentId}/status?newStatus=RESCHEDULED
   - **Then:** 400 Bad Request "Appointment completed, cannot modify status"

**Input Specification:**
```
PUT /api/appointments/{appointmentId}/status
{
  "newStatus": "enum (SCHEDULED, CONFIRMED, COMPLETED, CANCELLED, NO_SHOW, RESCHEDULED)",
  "consultationNotes": "string (required if newStatus=COMPLETED, max 3000 chars)",
  "recommendedTreatment": "string (optional, max 1000 chars)",
  "followUpInstructions": "string (optional, max 1000 chars)",
  "diagnosticTests": ["array of recommended tests (optional)"],
  "prescriptions": ["array of medications (optional)"]
}

GET /api/appointments/{appointmentId}/status-history
```

**Output Specification:**
```
{
  "success": true,
  "appointmentId": "UUID",
  "currentStatus": "COMPLETED",
  "previousStatus": "CONFIRMED",
  "updatedAt": "2024-01-16T10:30:00Z",
  "consultationNotes": "Patient presenting with mild headache...",
  "recommendedTreatment": "Rest and hydration",
  "statusHistory": [
    { "status": "SCHEDULED", "timestamp": "...", "changedBy": "..." },
    { "status": "CONFIRMED", "timestamp": "...", "changedBy": "..." },
    { "status": "COMPLETED", "timestamp": "...", "changedBy": "..." }
  ]
}
```

**Valid Status Transitions:**
```
SCHEDULED → CONFIRMED, CANCELLED, RESCHEDULED
CONFIRMED → COMPLETED, NO_SHOW, CANCELLED
COMPLETED → (immutable after 48h)
CANCELLED → (immutable)
NO_SHOW → (immutable)
RESCHEDULED → SCHEDULED
```

**Validation Rules:**
- Status transition must follow valid workflow graph
- Doctor must update status (authorization check)
- Consultation notes required for COMPLETED status (min 10 characters)
- Consultation notes max 3000 characters
- Recommended treatment max 1000 characters
- Appointments cannot be modified after 48 hours from final status
- NO_SHOW status only creatable by doctor within 24 hours of appointment
- Status change must include timestamp and updater ID

**Edge Cases & Error Handling:**
- Update non-existent appointment: Return 404 Not Found
- Invalid status enum value: Return 400 "Invalid status value"
- Consultation notes too short (<10 chars): Return 400 "Consultation notes too brief"
- Try to change COMPLETED after 48 hours: Return 400 "Appointment is immutable"
- Concurrent status updates: First succeeds, second gets 409 Conflict
- Doctor attempts to mark NO_SHOW >24h after appointment: Return 400 "NO_SHOW window closed"
- Patient tries to update status: Return 403 "Only doctors can update status"
- Update during database replication lag: Handle with optimistic locking
- Status update triggers payment refund calculation error: Log, process status anyway

## 5. Payment Domain

### REQ-PAY-1: Doctor Subscription Payment

**Feature:** Process recurring subscription billing for doctors with retry logic.

**Description:** Handle monthly/annual subscription billing through payment gateway with automatic retries and invoicing.

**Acceptance Criteria:**

1. **Payment intent created via payment gateway**
   - **Given:** Doctor renews subscription for 1 month at $99.99
   - **When:** POST /api/payments/subscription with valid payment method
   - **Then:** Payment intent created via Stripe/PayPal, request ID returned, status PENDING

2. **Successful payment updates SUBSCRIPTION status**
   - **Given:** Payment processes successfully
   - **When:** Payment completes at gateway
   - **Then:** Subscription status updates to ACTIVE, subscription end date calculated, confirmation email sent

3. **Failed payments retry automatically (3 attempts)**
   - **Given:** Payment fails (card declined)
   - **When:** Payment gateway returns failure
   - **Then:** Retry queued for 24 hours later, max 3 total attempts, doctor notified after 2nd failure

4. **Invoice generated and emailed to doctor**
   - **Given:** Subscription payment completes
   - **When:** Payment confirmed
   - **Then:** Invoice generated with invoice number, PDF created, email sent within 5 minutes

**Input Specification:**
```
POST /api/payments/subscription
{
  "doctorId": "UUID (required)",
  "amount": "float (required, > 0)",
  "period": "enum (MONTHLY, QUARTERLY, ANNUAL, required)",
  "paymentMethodId": "UUID (saved payment method)",
  "autoRenewal": "boolean (default true)",
  "couponCode": "string (optional)"
}

GET /api/payments/subscription/{doctorId}/history
POST /api/payments/subscription/{paymentId}/retry
```

**Output Specification:**
```
{
  "success": true,
  "paymentId": "UUID",
  "status": "SUCCESS or PENDING",
  "amount": 99.99,
  "period": "MONTHLY",
  "subscriptionEndDate": "2024-02-15",
  "invoiceNumber": "INV-2024-001",
  "transactionId": "stripe_pi_123456",
  "invoiceUrl": "https://...",
  "message": "Subscription payment processed successfully"
}
```

**Validation Rules:**
- Amount must be positive and match expected amount for period
- Period must be MONTHLY, QUARTERLY, or ANNUAL
- Payment method must exist and be valid
- Doctor must have no active failed payment retries for same period
- Invoice must include itemization and applicable taxes
- Transaction ID must be unique (from gateway)

**Edge Cases & Error Handling:**
- Card declined: Return 402 Payment Required with retry schedule
- Gateway timeout: Return 503, queue payment for retry, don't charge twice
- Doctor subscription already active: Return 409 "Subscription already active"
- Payment method expired: Return 400 "Payment method expired"
- Invalid coupon code: Return 400 "Coupon invalid or expired"
- Email sending fails: Subscription created anyway, email queued for retry
- Invoice generation fails: Payment succeeds, invoice generated asynchronously
- Duplicate payment within 1 minute: Return 409 "Duplicate payment detected"
- Doctor account deleted before payment completes: Refund payment, log event

### REQ-PAY-2: Platform Fee Processing

**Feature:** Collect patient platform fees per appointment with configurable pricing.

**Description:** Process platform fees collected from patients for each appointment with transparent breakdown and partial refunds.

**Acceptance Criteria:**

1. **Fee calculated per appointment (fixed or percentage)**
   - **Given:** Platform fee configured as 5% of consultation
   - **When:** $100 consultation booked
   - **Then:** Platform fee calculated as $5, total charged $105

2. **Payment collected at booking or completion**
   - **Given:** Patient books appointment
   - **When:** POST /api/appointments/book completes
   - **Then:** Platform fee charged immediately (optional: can defer to completion)

3. **Partial refunds issued for cancelled appointments**
   - **Given:** $5 platform fee charged, appointment cancelled 48 hours before
   - **When:** Cancellation processes
   - **Then:** Full $5 refund issued if >24h before, $0 if <24h before

4. **Fee breakdown visible to patient**
   - **Given:** Patient views appointment receipt
   - **When:** GET /api/appointments/{appointmentId}/receipt
   - **Then:** Consultation fee, platform fee, total fee shown separately

**Input Specification:**
```
POST /api/payments/platform-fee
{
  "appointmentId": "UUID (required)",
  "patientId": "UUID (required)",
  "feeAmount": "float (required, > 0)",
  "feeType": "enum (FIXED, PERCENTAGE)",
  "paymentMethodId": "UUID (required)"
}

POST /api/payments/refund/platform-fee
{
  "paymentId": "UUID (required)",
  "refundAmount": "float (required)",
  "reason": "string (required)"
}
```

**Output Specification:**
```
{
  "success": true,
  "paymentId": "UUID",
  "appointmentId": "UUID",
  "feeAmount": 5.00,
  "status": "SUCCESS",
  "transactionId": "stripe_ch_123456",
  "message": "Platform fee collected"
}
```

**Validation Rules:**
- Fee amount must be positive
- Fee must match calculated amount from configuration
- Appointment must exist and be in SCHEDULED or CONFIRMED status
- Payment method must be valid
- Refund amount cannot exceed original fee
- Refund must be processed within 7 days

**Edge Cases & Error Handling:**
- Fee calculation mismatch: Return 400 "Fee amount mismatch"
- Appointment cancelled, fee not charged: No refund needed
- Payment fails but appointment created: Appointment created, fee charged later
- Multiple concurrent fee charges: Prevent duplicate charges with idempotency key
- Refund requested > 7 days after payment: Allow (manual review possible)
- Payment method invalid: Return 400 with method validation error
- Doctor-set fee overrides platform fee: Use doctor-set fee
- Appointment deleted before fee charged: Cancel fee charge, don't create orphan payment

### REQ-PAY-3: Advance Appointment Payment

**Feature:** Optional upfront payment for appointments with automatic refund policy.

**Description:** Enable doctors to require advance payment for appointments with flexible refund terms.

**Acceptance Criteria:**

1. **Doctor can enable advance payment requirement**
   - **Given:** Doctor enables advance payment feature in profile settings
   - **When:** PUT /api/doctors/{doctorId} with advancePaymentRequired=true
   - **Then:** Setting saved, applied to all future appointments, doctor can set amount

2. **Amount configurable per appointment type**
   - **Given:** Doctor sets IN_PERSON appointments $50, VIDEO $25
   - **When:** POST /api/doctors/{doctorId}/payment-settings with amounts
   - **Then:** Amounts stored per appointment type, displayed during booking

3. **Payment captured before confirmation**
   - **Given:** Advance payment required, patient books appointment
   - **When:** POST /api/appointments/book triggers payment
   - **Then:** Payment captured immediately, appointment created after payment succeeds

4. **Automatic refund on cancellation (100% if >24h before)**
   - **Given:** Patient paid $50 advance, cancels 48 hours before
   - **When:** POST /api/appointments/{appointmentId}/cancel
   - **Then:** Full $50 refund initiated, patient notified, appears as credit within 3-5 business days

**Input Specification:**
```
POST /api/payments/advance-appointment
{
  "appointmentId": "UUID (required)",
  "patientId": "UUID (required)",
  "advanceAmount": "float (required, > 0)",
  "paymentMethodId": "UUID (required)"
}

PUT /api/doctors/{doctorId}/payment-settings
{
  "advancePaymentRequired": "boolean",
  "advanceAmountInPerson": "float (optional)",
  "advanceAmountVideo": "float (optional)",
  "advanceAmountPhone": "float (optional)",
  "refundPolicy": "enum (FULL_IF_24H, PARTIAL_REFUND, NO_REFUND)"
}

POST /api/payments/advance-appointment/{paymentId}/refund
{
  "refundAmount": "float (required, <= originalAmount)"
}
```

**Output Specification:**
```
{
  "success": true,
  "paymentId": "UUID",
  "appointmentId": "UUID",
  "advanceAmount": 50.00,
  "status": "SUCCESS or PENDING",
  "refundPolicy": "FULL_IF_24H",
  "message": "Advance payment captured"
}
```

**Validation Rules:**
- Feature must be enabled by doctor
- Amount must match doctor-configured amount for appointment type
- Advance amount must be positive
- Payment captured before appointment confirmation
- Refund calculated based on cancellation time and policy
- Maximum advance amount $1000 per appointment
- Minimum advance amount $1

**Edge Cases & Error Handling:**
- Doctor disables feature after patient books: Honor existing payment, allow refund per policy
- Payment succeeds but appointment creation fails: Issue refund immediately
- Refund amount exceeds original payment: Return 400 "Refund cannot exceed payment amount"
- Cancel within 1 hour of appointment (no refund): Return 200 with $0 refund notification
- Payment method fails: Appointment creation blocked, return 402 Payment Required
- Concurrent cancellations: First issues refund, second gets 409
- Doctor changes refund policy after payment: Use policy from time of payment
- Refund processed via different payment method: Use original method, fallback to account credit
- Appointment rescheduled (not cancelled): Advance payment applies to new appointment

### REQ-PAY-4: Payment History and Invoicing

**Feature:** Maintain comprehensive payment records with detailed invoicing.

**Description:** Track all payments with invoice generation, tax calculation, and detailed history retrieval.

**Acceptance Criteria:**

1. **All payments searchable by date range**
   - **Given:** User with 50 payments over 2 years
   - **When:** GET /api/payments/history/{userId}?dateFrom=2023-01-01&dateTo=2023-12-31
   - **Then:** All payments within range returned, paginated, sortable by date and amount

2. **Invoices include itemization and tax**
   - **Given:** Payment processed for $100 consultation
   - **When:** Invoice generated
   - **Then:** Invoice shows base amount $100, tax $8.50, total $108.50, itemized line items

3. **Monthly billing statement available**
   - **Given:** Doctor with 5 payments in January
   - **When:** GET /api/payments/statements/{userId}?month=2024-01
   - **Then:** PDF statement returned showing all January charges, total, balance due

4. **PDF download option for invoices**
   - **Given:** Invoice ID known
   - **When:** GET /api/payments/invoices/{invoiceId}/download
   - **Then:** PDF file returned, file named consistently (INV-YYYY-MM-000001.pdf)

**Input Specification:**
```
GET /api/payments/history/{userId}
  Query Parameters:
  - dateFrom: date (YYYY-MM-DD, optional)
  - dateTo: date (YYYY-MM-DD, optional)
  - paymentType: enum (SUBSCRIPTION, PLATFORM_FEE, ADVANCE_APPOINTMENT)
  - status: enum (SUCCESS, FAILED, PENDING, REFUNDED)
  - sortBy: enum (date, amount, status)
  - order: enum (asc, desc)
  - page: integer (default 1)
  - pageSize: integer (default 20, max 100)

GET /api/payments/statements/{userId}?month=YYYY-MM
GET /api/payments/invoices/{invoiceId}/download
```

**Output Specification:**
```
{
  "success": true,
  "payments": [
    {
      "paymentId": "UUID",
      "date": "2024-01-15",
      "amount": 100.00,
      "type": "SUBSCRIPTION",
      "status": "SUCCESS",
      "invoiceNumber": "INV-2024-001",
      "transactionId": "stripe_pi_123456",
      "description": "Monthly subscription (Jan 2024)"
    }
  ],
  "pagination": {
    "page": 1,
    "pageSize": 20,
    "totalCount": 50,
    "hasNextPage": true
  },
  "summary": {
    "totalAmount": 5000.00,
    "successfulPayments": 48,
    "failedPayments": 2
  }
}
```

**Validation Rules:**
- Date range max 5 years
- Page size max 100 items per page
- Invoice must include: invoice number, date, itemization, subtotal, tax, total
- Tax calculation must be correct for user location
- Only authenticated user can view own payment history (authorization check)
- Invoice PDF must be readable and compliant with standards
- Payment records immutable after 30 days

**Edge Cases & Error Handling:**
- Date range exceeds 5 years: Return 400 "Date range cannot exceed 5 years"
- Invalid invoice ID: Return 404 Not Found
- PDF generation fails: Return 503 Service Unavailable, queue for generation
- Invoice requested for refunded payment: Still return invoice with refund notation
- User attempts to view other user's payments: Return 403 Forbidden
- Payment with no corresponding appointment: Still include in history (e.g., subscription)
- Very large payment history (10000+ records): Paginate strictly, return warning if near limit
- Date filter edge case (exact day boundaries): Inclusive of both dates
- Export entire history: Limited to last 7 years, return as ZIP with multiple PDFs
- Tax rate changed between payment and invoice generation: Use rate from payment date

## 6. Recommendation Engine Domain

### REQ-REC-1: Doctor Recommendation by Symptoms

**Feature:** Suggest appropriate doctors based on patient symptoms and geographic location.

**Description:** Analyze patient symptoms and provide ranked list of available doctors with matching specializations.

**Acceptance Criteria:**

1. **Symptom-to-specialization mapping applied**
   - **Given:** Patient reports Chest Pain and Shortness of Breath
   - **When:** POST /api/recommendations/doctors with symptoms array
   - **Then:** Symptoms mapped to Cardiology specialization, cardiologists returned

2. **Recommendations ranked by doctor rating**
   - **Given:** 3 cardiologists available (ratings: 4.8, 4.2, 4.5)
   - **When:** GET /api/recommendations/doctors response
   - **Then:** Doctors returned in order: 4.8 star, 4.5 star, 4.2 star

3. **Availability filtered (active subscription + available slots)**
   - **Given:** Cardiologist profile exists with INACTIVE subscription
   - **When:** GET /api/recommendations/doctors
   - **Then:** Inactive doctor excluded from results, only ACTIVE subscriptions shown

4. **Max 20 results returned**
   - **Given:** 100 matching cardiologists in system
   - **When:** GET /api/recommendations/doctors
   - **Then:** Top 20 results returned, with pagination indicator for more

**Input Specification:**
```
POST /api/recommendations/doctors
{
  "symptoms": ["array of symptom IDs (min 1, max 20)"],
  "location": {
    "city": "string (optional)",
    "state": "string (optional)",
    "zipCode": "string (optional)",
    "radiusKm": "float (optional, default 50)"
  },
  "preferences": {
    "minRating": "float (default 0, range 0-5)",
    "language": "string (optional, e.g., 'es', 'en')",
    "appointmentType": "enum (IN_PERSON, VIDEO_CONSULTATION, PHONE_CONSULTATION)",
    "nextAvailableDaysFrom": "integer (default 0)"
  },
  "patientId": "UUID (optional, for personalization)"
}

GET /api/specializations
GET /api/symptoms
```

**Output Specification:**
```
{
  "success": true,
  "recommendations": [
    {
      "doctorId": "UUID",
      "doctorName": "string",
      "specializations": ["array"],
      "averageRating": 4.8,
      "reviewCount": 150,
      "yearsOfExperience": 15,
      "location": "City, State",
      "nextAvailableSlot": "2024-01-20T10:00:00Z",
      "appointmentTypes": ["IN_PERSON", "VIDEO_CONSULTATION"],
      "languages": ["en", "es"],
      "matchScore": 0.95,
      "distanceKm": 8.5
    }
  ],
  "totalResults": 42,
  "pageSize": 20,
  "generatedAt": "timestamp"
}
```

**Validation Rules:**
- Symptoms must be from active symptoms list
- Location must be valid if provided
- Radius must be positive (1-500 km)
- Min rating must be 0-5
- Max 20 results per request
- Only ACTIVE doctors included
- Only doctors with available slots in next 30 days included
- Recommendation score must be 0-1 range

**Edge Cases & Error Handling:**
- Invalid symptom ID: Return 400 "Symptom not found"
- No matching specializations: Return 200 with empty recommendations array
- No available doctors in radius: Return 200, suggest expanding radius
- Invalid location: Return 400 with geocoding error
- All matching doctors have full schedules: Return 200 with message "No availability in selected timeframe"
- Patient location not found: Return 400 "Invalid location"
- Very large symptom list (>20): Return 400 "Maximum 20 symptoms"
- Radius 0 or negative: Return 400 "Radius must be positive"
- Recommendation engine timeout (>5 seconds): Return 503 with cached recommendations
- Symptom-specialization mapping missing: Skip symptom, still return results for others

### REQ-REC-2: Doctor Ranking Algorithm

**Feature:** Score doctors based on qualifications and patient feedback.

**Description:** Calculate composite ranking score combining rating, experience, reviews, and response metrics.

**Acceptance Criteria:**

1. **Ranking factors: average rating (40%), reviews count (20%), experience (20%), response time (20%)**
   - **Given:** Doctor with 4.5 rating (40pts), 50 reviews (20pts), 10yr exp (20pts), 4hr response (20pts)
   - **When:** Score calculated
   - **Then:** Composite score = (4.5/5×40) + (min(50,100)/100×20) + (10/30×20) + (24-4)/24×20) = high score

2. **Minimum 3 reviews required for ranking eligibility**
   - **Given:** Doctor with 2 reviews and 4.8 rating
   - **When:** GET /api/recommendations/doctors
   - **Then:** Doctor excluded from ranking algorithm (marked ineligible for ranking)

3. **Recent reviews weighted higher**
   - **Given:** One 4-star review from 2 months ago, one 5-star from today
   - **When:** Average rating calculated
   - **Then:** Recent 5-star weighted more, overall rating skewed toward 5.0

4. **Ranking updated daily**
   - **Given:** New review submitted for doctor
   - **When:** Review approved
   - **Then:** Ranking recalculated in next daily batch (updated within 24 hours)

**Input Specification:**
```
GET /api/doctors/{doctorId}/ranking-score
GET /api/doctors/{doctorId}/ranking-components
POST /api/admin/recommendations/recalculate-rankings
  (for manual trigger, normally scheduled daily)
```

**Output Specification:**
```
{
  "success": true,
  "doctorId": "UUID",
  "overallScore": 0.87,
  "scoreComponents": {
    "ratingScore": 0.90,        // 4.5/5 → 90%
    "reviewScore": 0.80,        // 80 reviews → 80%
    "experienceScore": 0.67,    // 10 years / 15 max → 67%
    "responseScore": 0.75       // avg 5.5 hours response
  },
  "rankingEligible": true,
  "reviewCount": 80,
    "averageRating": 4.5,
  "lastUpdated": "2024-01-15T00:00:00Z"
}
```

**Validation Rules:**
- Minimum 3 reviews required to be ranked
- Overall score must be 0-1 range
- Each component score 0-1 range
- Experience score based on 0-30 year scale
- Response time score based on 0-24 hour scale
- Recent reviews (< 90 days) weighted 1.5x
- Review count capped at 100 for scoring purposes
- Ranking updated daily at 2 AM UTC

**Edge Cases & Error Handling:**
- Doctor with 0 reviews: Exclude from ranking, return "Not enough reviews for ranking"
- Doctor with all 1-star reviews: Still ranked, low score reflects feedback
- Doctor just added (no historical data): Exclude until 3 reviews received
- Response time data missing: Use system average (not penalize doctor)
- Database query timeout during ranking: Use cached score from previous day
- Multiple concurrent ranking calculations: Serialize updates with write lock
- Historical review deleted: Recalculate ranking immediately
- Doctor deletes account: Remove from ranking system, clean up calculations

### REQ-REC-3: Specialization Matching

**Feature:** Map patient symptoms to medical specializations dynamically.

**Description:** Establish and maintain symptom-to-specialization relationships for intelligent doctor matching.

**Acceptance Criteria:**

1. **Each symptom linked to multiple specializations**
   - **Given:** Symptom "Chest Pain"
   - **When:** GET /api/symptoms/chest-pain/specializations
   - **Then:** Returns [Cardiology (primary), Internal Medicine (secondary), Emergency Medicine (tertiary)]

2. **Symptom severity considered in weighting**
   - **Given:** Patient reports MODERATE "Back Pain"
   - **When:** Recommendations generated
   - **Then:** Orthopedics weighted higher than General Practice, severity influences ranking

3. **Primary specialization weighted 60%, secondary 40%**
   - **Given:** "Chest Pain" → Cardiology (60%) and Internal Medicine (40%)
   - **When:** Recommendation score calculated
   - **Then:** Cardiologists score higher than Internal Medicine doctors

4. **Custom mappings maintainable**
   - **Given:** Admin adds new symptom "Vertigo"
   - **When:** POST /api/admin/symptoms with specialization mappings
   - **Then:** Symptom created, linked to ENT (60%), Neurology (40%), searchable immediately

**Input Specification:**
```
GET /api/specializations
GET /api/symptoms
GET /api/symptoms/{symptomId}/specializations
GET /api/specializations/{specializationId}/symptoms

POST /api/admin/symptoms
{
  "name": "string (required, unique)",
  "description": "string (optional)",
  "specializations": [
    {
      "specializationId": "UUID",
      "weight": "float (60 for primary, 40 for secondary, etc.)"
    }
  ],
  "isActive": "boolean (default true)"
}

PUT /api/admin/symptoms/{symptomId}
POST /api/admin/symptom-specialization-mappings
```

**Output Specification:**
```
{
  "success": true,
  "symptom": {
    "symptomId": "UUID",
    "name": "Chest Pain",
    "description": "string",
    "specializations": [
      {
        "specializationId": "UUID",
        "name": "Cardiology",
        "weight": 60
      },
      {
        "specializationId": "UUID",
        "name": "Internal Medicine",
        "weight": 40
      }
    ],
    "isActive": true
  }
}
```

**Validation Rules:**
- Symptom name must be unique
- Specialization must exist in system
- Weight must be positive number
- Sum of weights for mapping = 100 (multiple specializations)
- Specialization must be ACTIVE
- Description max 500 characters
- Only admins can create/modify symptom mappings

**Edge Cases & Error Handling:**
- Create symptom with non-existent specialization: Return 400 "Specialization not found"
- Duplicate symptom name: Return 409 "Symptom already exists"
- Weight sum > 100: Return 400 "Specialization weights must sum to 100"
- Delete symptom with active use: Return 409 "Cannot delete symptom with active appointments"
- Modify weight for existing mapping: Apply change in next daily ranking update
- Add new specialization to existing symptom: Recalculate rankings immediately
- Specialization deactivated while mapped: Remove from recommendations, log event
- Concurrent symptom/specialization updates: Serialize with write lock

### REQ-REC-4: Personalized Recommendations

**Feature:** Tailor recommendations to individual patient history and preferences.

**Description:** Enhance recommendations using patient history, preferences, and past interactions.

**Acceptance Criteria:**

1. **Previous doctors' specializations boost ranking**
   - **Given:** Patient previously saw Cardiologist and good appointment with orthopedist
   - **When:** GET /api/recommendations/doctors with similar symptoms
   - **Then:** Cardiologists and orthopedists ranked higher despite similar symptoms

2. **Time zone considered for availability**
   - **Given:** Patient in PST, doctor in EST
   - **When:** GET /api/doctors/{doctorId}/slots
   - **Then:** Availability displayed in patient's timezone (PST), scheduling accommodates difference

3. **Preferred language filters applied**
   - **Given:** Patient speaks Spanish, preferred language set to "es"
   - **When:** GET /api/recommendations/doctors with language preference
   - **Then:** Spanish-speaking doctors prioritized, non-speakers deprioritized

4. **Blacklisted doctors excluded**
   - **Given:** Patient blacklisted Doctor X (previous bad experience)
   - **When:** GET /api/recommendations/doctors
   - **Then:** Doctor X excluded from results, no exceptions

**Input Specification:**
```
POST /api/patients/{patientId}/preferences
{
  "preferredLanguages": ["array of language codes"],
  "preferredSpecializations": ["array of specialization IDs"],
  "appointmentTypePreference": "enum (IN_PERSON, VIDEO, PHONE, any)",
  "timeZone": "string (timezone from IANA database)",
  "blacklistedDoctors": ["array of doctor IDs"],
  "maxDistanceKm": "float (optional)"
}

GET /api/patients/{patientId}/doctor-history
GET /api/patients/{patientId}/recommendations/personalized
```

**Output Specification:**
```
{
  "success": true,
  "recommendations": [
    {
      "doctorId": "UUID",
      "doctorName": "string",
      "matchReasons": [
        "Previously saw a similar specialist",
        "Speaks your preferred language",
        "High availability in your timezone"
      ],
      "personalizationScore": 0.95,
      "overallScore": 0.92
    }
  ],
  "preferences": {
    "appliedFilters": ["language", "specialization", "distance"],
    "blacklistedCount": 2
  }
}
```

**Validation Rules:**
- Language codes must be valid ISO 639-1 or ISO 639-2
- Specialization IDs must exist
- Appointment type must be valid enum
- Timezone must be valid IANA timezone
- Max distance must be positive
- Blacklist doctors must exist in system
- Personalization score 0-1 range
- Preferences retained for 2 years minimum

**Edge Cases & Error Handling:**
- Patient has no history: Return recommendations using default algorithm
- All doctors in area blacklisted: Return message "Consider expanding search or removing blacklists"
- Invalid timezone format: Return 400 "Invalid timezone"
- Patient deletes blacklist entry but wants to re-add: Allow adding back
- Doctor deleted but still in blacklist: Keep entry for history, don't error
- Preference update during recommendation query: Use updated preferences immediately
- Patient timezone different from current location: Use patient timezone preference
- All preferred doctors fully booked: Return available backup recommendations
- Specialization preference too specific (only 1 match): Suggest related specializations

## 7. Reviews & Ratings Domain

### REQ-REV-1: Doctor Review Submission

**Feature:** Enable patients to rate and review doctors after appointments.

**Description:** Collect patient feedback with anonymous option, content validation, and moderation workflow.

**Acceptance Criteria:**

1. **Reviews submittable only after appointment completion**
   - **Given:** Appointment with COMPLETED status
   - **When:** POST /api/reviews with appointment ID
   - **Then:** Review created, validation passes, stored with PENDING status

2. **One review per appointment maximum**
   - **Given:** Patient attempts to submit 2nd review for same appointment
   - **When:** POST /api/reviews with same appointmentId
   - **Then:** 409 Conflict error "Review already submitted for this appointment"

3. **Anonymous option available**
   - **Given:** Patient checks "Submit anonymously" checkbox
   - **When:** POST /api/reviews with isAnonymous=true
   - **Then:** Review submitted, patient name hidden from public view, anonymous in email

4. **Review enters PENDING state for moderation**
   - **Given:** Review submitted
   - **When:** POST /api/reviews completes
   - **Then:** Status = PENDING, visibility=PRIVATE, hidden from public, admin notified

**Input Specification:**
```
POST /api/reviews
{
  "patientId": "UUID (required)",
  "doctorId": "UUID (required)",
  "appointmentId": "UUID (required, must be COMPLETED)",
  "rating": "integer (required, range 1-5)",
  "title": "string (required, max 100 chars)",
  "reviewText": "string (required, min 10 chars, max 5000 chars)",
  "isAnonymous": "boolean (default false)",
  "wouldRecommend": "boolean (optional)"
}

GET /api/reviews/{reviewId}
PUT /api/reviews/{reviewId}
DELETE /api/reviews/{reviewId}
```

**Output Specification:**
```
{
  "success": true,
  "reviewId": "UUID",
  "status": "PENDING",
  "visibility": "PRIVATE",
  "message": "Review submitted successfully and is pending approval",
  "estimatedApprovalTime": "4 hours"
}
```

**Validation Rules:**
- Rating must be integer 1-5
- Title max 100 characters, min 5 characters
- Review text max 5000 characters, min 10 characters
- Appointment must have status COMPLETED
- Appointment must be between patient and doctor
- Only one review per appointment
- Appointment must be completed at least 1 hour ago (cooldown)
- Patient must not have pending review for same doctor

**Edge Cases & Error Handling:**
- Appointment not completed: Return 400 "Can only review completed appointments"
- Appointment completed < 1 hour ago: Return 400 "Wait at least 1 hour after appointment"
- Rating not integer: Return 400 "Rating must be whole number 1-5"
- Review text < 10 chars: Return 400 "Review must be at least 10 characters"
- Profanity detected in review: Flag for manual review, still accept
- Patient already has pending review: Return 400 "You have a pending review for this doctor"
- Appointment deleted: Return 410 Gone
- Concurrent review submissions: Last one overwrites (or return 409 if already exists)
- Anonymous + personally identifying info in text: Allow (not enforced technically)
- Doctor who was blacklisted tries to review: Allow review submission

### REQ-REV-2: Review Moderation

**Feature:** Approve/reject reviews for policy compliance and content standards.

**Description:** Implement moderation workflow to ensure quality and policy-compliant reviews before publication.

**Acceptance Criteria:**

1. **Admin reviews PENDING reviews**
   - **Given:** Review submitted, status PENDING
   - **When:** GET /api/admin/reviews?status=PENDING
   - **Then:** Review returned with full content, timestamp, patient/doctor info (anonymized if applicable)

2. **Inappropriate content rejected**
   - **Given:** Review contains hate speech or threats
   - **When:** Admin clicks reject
   - **Then:** Review status = REJECTED, visibility = PRIVATE, reason stored, patient notified

3. **Approved reviews visible within 4 hours**
   - **Given:** Review approved at 2:00 PM
   - **When:** Review visibility updated
   - **Then:** Status = APPROVED, visibility = PUBLIC, appears in doctor's review list by 6:00 PM

4. **Rejection reason emailed to reviewer**
   - **Given:** Review rejected for "Policy violation"
   - **When:** Rejection status saved
   - **Then:** Email sent to patient with rejection reason, appeal instructions, within 1 minute

**Input Specification:**
```
GET /api/admin/reviews?status=PENDING&page=1&pageSize=20
GET /api/admin/reviews/{reviewId}

PUT /api/admin/reviews/{reviewId}/approve
{
  "approvalNotes": "string (optional, internal only)"
}

PUT /api/admin/reviews/{reviewId}/reject
{
  "rejectionReason": "enum (HATE_SPEECH, THREATS, SPAM, IRRELEVANT, OTHER)",
  "rejectionDetails": "string (max 500 chars, shown to patient)",
  "appealable": "boolean (default true)"
}

POST /api/reviews/{reviewId}/appeal
{
  "appealReason": "string (max 500 chars)"
}
```

**Output Specification:**
```
{
  "success": true,
  "reviewId": "UUID",
  "status": "APPROVED or REJECTED",
  "action": "APPROVED or REJECTED",
  "visibility": "PUBLIC or PRIVATE",
  "message": "Review approved and is now visible" or "Review rejected: {reason}",
  "notificationSent": true
}
```

**Validation Rules:**
- Review must be status PENDING
- Rejection reason must be from enum
- Rejection details max 500 characters
- Approval/rejection recorded with admin ID and timestamp
- Patient can appeal rejected review once
- Appeal window 30 days from rejection
- Moderation completed within 24 hours SLA
- Admin notes visible only to admins

**Edge Cases & Error Handling:**
- Admin attempts to approve already approved review: Return 409 "Review already approved"
- Patient appeals rejected review within 30 days: Queue for re-review
- Appeal also rejected: No further appeals allowed, review remains REJECTED
- Inappropriate rejection reason sent to patient: Admin logs reviewed, potential retraining
- Review approved but doctor profile deleted: Keep review APPROVED for historical record
- Concurrent moderation attempts (2 admins): First action wins, second gets 409
- Moderation takes >24 hours: Flag for escalation, auto-approve if exceeds 48 hours
- Invalid rejection reason enum: Return 400 "Invalid rejection reason"
- Patient appeals after 30 days: Return 400 "Appeal window closed"

### REQ-REV-3: Rating Aggregation

**Feature:** Calculate and display doctor average ratings with trend analysis.

**Description:** Aggregate approved reviews into meaningful rating metrics with historical trending.

**Acceptance Criteria:**

1. **Average rating updated within 1 hour of new review**
   - **Given:** New review approved at 3:00 PM
   - **When:** Aggregation job runs at 3:55 PM
   - **Then:** Average rating recalculated, doctor profile updated, visible within 1 hour

2. **Rating range 0-5 with 1 decimal precision**
   - **Given:** 3 reviews: 5-star, 5-star, 4-star
   - **When:** Average calculated
   - **Then:** Average = 4.7 stars (not 4.67, rounded to 1 decimal)

3. **Review count displayed alongside rating**
   - **Given:** Doctor with 42 approved reviews
   - **When:** GET /api/doctors/{doctorId}
   - **Then:** Returns {averageRating: 4.5, totalReviews: 42, ratingText: "Excellent"}

4. **Rating trend visible (last 30 days, 3 months, all-time)**
   - **Given:** Doctor's ratings over time
   - **When:** GET /api/doctors/{doctorId}/rating-trend
   - **Then:** Returns arrays: last30Days [4.2, 4.3, 4.4...], last3Months [...], allTime [...]

**Input Specification:**
```
GET /api/doctors/{doctorId}/rating
GET /api/doctors/{doctorId}/rating-trend
GET /api/doctors/{doctorId}/rating-breakdown
  (returns count of 1-star, 2-star, etc.)

POST /api/admin/ratings/recalculate
  (manual trigger for all or specific doctor)
```

**Output Specification:**
```
{
  "success": true,
  "doctorId": "UUID",
  "averageRating": 4.5,
  "totalReviews": 42,
  "ratingCategory": "Excellent",    // 4.5-5.0
  "ratingBreakdown": {
    "5stars": 25,
    "4stars": 12,
    "3stars": 4,
    "2stars": 1,
    "1star": 0
  },
  "trend": {
    "last30Days": {
      "averageRating": 4.6,
      "reviewCount": 8,
      "trend": "UP"
    },
    "last3Months": {
      "averageRating": 4.5,
      "reviewCount": 18,
      "trend": "STABLE"
    },
    "allTime": {
      "averageRating": 4.5,
      "reviewCount": 42,
      "trend": "UP"
    }
  },
  "lastUpdated": "2024-01-15T15:45:00Z"
}
```

**Validation Rules:**
- Only APPROVED reviews included in average
- Rating rounded to 1 decimal place
- Review count includes only APPROVED reviews
- Trend calculation must span exact time periods
- Minimum 1 review to display rating
- Rating category: Excellent (4.5-5.0), Very Good (4.0-4.49), Good (3.0-3.99), Fair (2.0-2.99), Poor (0-1.99)
- Aggregation runs hourly, on-demand recalculation available for admins

**Edge Cases & Error Handling:**
- Doctor with 0 reviews: Return averageRating=0, display "No ratings yet"
- Doctor with 1 review: Display rating even though single data point
- Rating calculation during review deletion: Recalculate immediately
- Floating point precision error (4.333... rounded): Banker's rounding used
- Trend period overlaps (query last 30 days vs last 3 months): Separate calculations
- Doctor rating below 2.0: Flag for quality review, potential notification to doctor
- All recent reviews are 1-star: Calculate honestly, alert doctor to contact support
- Database aggregation query timeout (>30 sec): Use cached value, queue retry
- Concurrent rating recalculations: Serialize with write lock, last update wins

### REQ-REV-4: Review Listing and Filtering

**Feature:** Display doctor reviews with pagination, sorting, and filtering options.

**Description:** Provide patients with comprehensive review search and filtering to inform doctor selection.

**Acceptance Criteria:**

1. **Reviews paginated (5 per page)**
   - **Given:** Doctor with 23 approved reviews
   - **When:** GET /api/doctors/{doctorId}/reviews?page=1
   - **Then:** First 5 reviews returned, pagination shows page 1 of 5, hasNextPage=true

2. **Sortable by date (newest/oldest) and rating (highest/lowest)**
   - **Given:** Reviews with mixed dates and ratings
   - **When:** GET /api/doctors/{doctorId}/reviews?sortBy=rating&order=desc
   - **Then:** Reviews sorted 5-star to 1-star, each rating chronologically

3. **Helpful/not helpful voting enabled**
   - **Given:** Review displayed
   - **When:** Patient clicks "Helpful"
   - **Then:** helpfulCount incremented, vote recorded, user can change vote

4. **Filtering by rating range (3-5 stars, etc.)**
   - **Given:** Patient wants to see only high ratings
   - **When:** GET /api/doctors/{doctorId}/reviews?minRating=4&maxRating=5
   - **Then:** Only 4-star and 5-star reviews returned

**Input Specification:**
```
GET /api/doctors/{doctorId}/reviews
  Query Parameters:
  - page: integer (default 1)
  - pageSize: integer (default 5, min 1, max 50)
  - sortBy: enum (date, rating, helpful)
  - order: enum (asc, desc)
  - minRating: integer (1-5, optional)
  - maxRating: integer (1-5, optional)
  - appointmentType: enum (IN_PERSON, VIDEO, PHONE, optional)
  - searchText: string (optional, searches review text)
  - since: date (YYYY-MM-DD, optional, shows reviews after date)

POST /api/reviews/{reviewId}/helpful
{
  "isHelpful": "boolean (true for helpful, false for not helpful)"
}

GET /api/reviews/{reviewId}/helpful-count
```

**Output Specification:**
```
{
  "success": true,
  "doctorId": "UUID",
  "reviews": [
    {
      "reviewId": "UUID",
      "rating": 5,
      "title": "Excellent care and very attentive",
      "text": "Doctor X really listens...",
      "patientName": "Anonymous" or "John D.",
      "appointmentType": "IN_PERSON",
      "createdAt": "2024-01-10T10:00:00Z",
      "helpfulCount": 12,
      "notHelpfulCount": 2,
      "userVote": "HELPFUL" or "NOT_HELPFUL" or null
    }
  ],
  "pagination": {
    "page": 1,
    "pageSize": 5,
    "totalCount": 23,
    "totalPages": 5,
    "hasNextPage": true,
    "hasPreviousPage": false
  },
  "filters": {
    "ratingDistribution": { "5": 12, "4": 8, "3": 2, "2": 1, "1": 0 },
    "appointmentTypes": ["IN_PERSON", "VIDEO"]
  }
}
```

**Validation Rules:**
- Page number must be positive integer
- Page size min 1, max 50 (default 5)
- Sort field must be valid (date, rating, helpful)
- Rating filter: minRating <= maxRating if both provided
- Search text max 100 characters
- Only APPROVED reviews returned
- Helpful/not helpful votes one per user per review
- Anonymous reviews still return anonymized name

**Edge Cases & Error Handling:**
- Page number exceeds total pages: Return empty array with pagination info
- Invalid sort field: Return 400 "Invalid sort field"
- minRating > maxRating: Return 400 "Minimum rating must be <= maximum"
- Search text special characters: Escape for database query
- No reviews match filter: Return 200 with empty array, pagination metadata
- User votes helpful and then not helpful: Update vote, counts adjust
- Very high pagination number (page 1000000): Return 404 or last page
- Search finds no matching reviews: Return empty array with message
- Doctor deleted but reviews still visible: Display "Doctor profile removed"
- Concurrent helpful votes: Last vote wins, counts recalculate
- Filter all 1-star reviews only: Allow, display lower ratings prominently

---

## Cross-Domain Requirements

### REQ-CROSS-1: Data Consistency

All domain operations must maintain referential integrity and ACID compliance across services.

### REQ-CROSS-2: Audit Trail

All critical operations (payments, status changes, user modifications) logged with timestamp and user ID.

### REQ-CROSS-3: Role-Based Access Control

Users access only data and operations permitted for their role (DOCTOR, PATIENT, ADMIN).

### REQ-CROSS-4: Error Handling

All errors return appropriate HTTP status codes with descriptive messages and request IDs.

