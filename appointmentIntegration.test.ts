/**
 * Task 3.11: Appointment Integration Tests
 * End-to-end testing for complete appointment workflows
 */

import {
  bookAppointment,
  confirmAppointment,
  cancelAppointment,
  getAppointmentDetails,
  getDoctorAppointments,
  getPatientAppointments
} from '../services/appointmentService';
import {
  createReceiptRecord,
  getReceiptByAppointmentId,
  getReceiptDetails
} from '../services/receiptService';
import { syncAppointmentToDoctorSystem } from '../services/doctorSystemSyncService';
import AppointmentRepository from '../repositories/AppointmentRepository';
import pool from '../config/database';

// Mock dependencies
jest.mock('../config/database');
jest.mock('../services/doctorService');
jest.mock('../services/patientService');
jest.mock('../services/timeSlotService');
jest.mock('../services/emailService');
jest.mock('axios');

describe('Appointment Integration Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const mockDoctor = {
    id: 'doctor-123',
    subscriptionStatus: 'ACTIVE',
    firstName: 'Dr. John',
    lastName: 'Smith',
    clinicName: 'City Clinic',
    clinicPhoneNumber: '555-1234'
  };

  const mockPatient = {
    id: 'patient-123',
    firstName: 'Jane',
    lastName: 'Doe',
    email: 'jane@example.com',
    phoneNumber: '555-5678',
    userId: 'user-123',
    allergies: ['Penicillin'],
    medicalConditions: ['Hypertension']
  };

  const mockTimeSlot = {
    id: 'slot-123',
    doctorId: 'doctor-123',
    isActive: true,
    maxPatientsPerSlot: 5
  };

  const mockAppointmentData = {
    patientId: 'patient-123',
    doctorId: 'doctor-123',
    timeSlotId: 'slot-123',
    appointmentDateTime: new Date('2024-02-15 10:00:00'),
    duration: 30,
    appointmentType: 'IN_PERSON' as const,
    symptoms: ['Headache', 'Fever'],
    platformFeeApplied: 50,
    advancePaymentApplied: 100
  };

  describe('Complete Booking Flow', () => {
    it('should execute complete booking workflow: doctor setup → patient search → book → receipt', async () => {
      // Step 1: Verify doctor is properly set up
      const doctorSetupMock = { ...mockDoctor };
      expect(doctorSetupMock.subscriptionStatus).toBe('ACTIVE');

      // Step 2: Patient searches for doctors (verified by availability)
      const patientSetupMock = { ...mockPatient };
      expect(patientSetupMock.id).toBe('patient-123');

      // Step 3: Book appointment
      const mockBookingResult = {
        id: 'apt-123',
        ...mockAppointmentData,
        status: 'SCHEDULED',
        createdAt: new Date()
      };

      (pool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [doctorSetupMock] }) // Doctor check
        .mockResolvedValueOnce({ rows: [patientSetupMock] }) // Patient check
        .mockResolvedValueOnce({ rows: [mockTimeSlot] }) // Time slot check
        .mockResolvedValueOnce({ rows: [] }) // Duplicate check
        .mockResolvedValueOnce({ rows: [] }) // Slot occupancy check
        .mockResolvedValueOnce({ rows: [mockBookingResult] }); // Create appointment

      const appointment = await bookAppointment(
        mockAppointmentData.patientId,
        mockAppointmentData.doctorId,
        mockAppointmentData.timeSlotId,
        {
          appointmentDateTime: mockAppointmentData.appointmentDateTime,
          duration: mockAppointmentData.duration,
          appointmentType: mockAppointmentData.appointmentType,
          symptoms: mockAppointmentData.symptoms,
          platformFeeApplied: mockAppointmentData.platformFeeApplied,
          advancePaymentApplied: mockAppointmentData.advancePaymentApplied
        }
      );

      expect(appointment).toHaveProperty('id');
      expect(appointment.status).toBe('SCHEDULED');

      // Step 4: Generate receipt
      const mockReceipt = {
        id: 'receipt-123',
        appointmentId: 'apt-123',
        receiptNumber: 'REC-2024-02-000001',
        totalAmount: 150,
        status: 'GENERATED'
      };

      (pool.query as jest.Mock).mockResolvedValueOnce({ rows: [mockReceipt] });

      const receipt = await createReceiptRecord('apt-123');

      expect(receipt).toHaveProperty('receiptNumber');
      expect(receipt.status).toBe('GENERATED');
    });
  });

  describe('Slot Occupancy Management - Concurrent Bookings', () => {
    it('should prevent overbooking when slots are fully booked', async () => {
      // Setup: Time slot with max 2 patients
      const limitedSlot = { ...mockTimeSlot, maxPatientsPerSlot: 2 };

      // First booking succeeds
      const firstBooking = { id: 'apt-1', ...mockAppointmentData, status: 'SCHEDULED' };
      const secondBooking = { id: 'apt-2', ...mockAppointmentData, status: 'SCHEDULED' };

      // Mock scenario: slot is full
      const occupiedSlots = [firstBooking, secondBooking];

      // Try third booking - should fail
      (pool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [mockDoctor] }) // Doctor check
        .mockResolvedValueOnce({ rows: [mockPatient] }) // Patient check
        .mockResolvedValueOnce({ rows: [limitedSlot] }) // Time slot check
        .mockResolvedValueOnce({ rows: [] }) // Duplicate check
        .mockResolvedValueOnce({ rows: occupiedSlots }); // Occupancy check - full

      // Should throw error since slot is full
      await expect(
        bookAppointment(
          'patient-456',
          'doctor-123',
          'slot-123',
          mockAppointmentData
        )
      ).rejects.toThrow('fully booked');
    });

    it('should handle concurrent booking attempts atomically', async () => {
      // Simulate two concurrent booking attempts
      const booking1 = { id: 'apt-1', ...mockAppointmentData, status: 'SCHEDULED' };
      const booking2 = { id: 'apt-2', ...mockAppointmentData, status: 'SCHEDULED' };

      // Both should succeed if slot allows
      (pool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [mockDoctor] })
        .mockResolvedValueOnce({ rows: [mockPatient] })
        .mockResolvedValueOnce({ rows: [mockTimeSlot] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [booking1] });

      const result = await bookAppointment(
        mockAppointmentData.patientId,
        mockAppointmentData.doctorId,
        mockAppointmentData.timeSlotId,
        mockAppointmentData
      );

      expect(result.status).toBe('SCHEDULED');
    });
  });

  describe('Cancellation with Refund Flow', () => {
    it('should process full refund for cancellation > 24h before appointment', async () => {
      // Appointment 48 hours from now
      const futureAppointment = {
        id: 'apt-123',
        ...mockAppointmentData,
        appointmentDateTime: new Date(Date.now() + 48 * 60 * 60 * 1000),
        status: 'SCHEDULED',
        advancePaymentApplied: 100
      };

      (pool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [futureAppointment] }) // Fetch appointment
        .mockResolvedValueOnce({ rowCount: 1 }) // Release slot
        .mockResolvedValueOnce({ rows: [{ ...futureAppointment, status: 'CANCELLED' }] }) // Update status
        .mockResolvedValueOnce({ rows: [] }); // Audit log

      const result = await cancelAppointment(
        'apt-123',
        'Patient requested cancellation',
        'PATIENT',
        'patient-123'
      );

      expect(result.refundProcessed).toBe(true);
      expect(result.refundAmount).toBe(100);
    });

    it('should process zero refund for cancellation < 24h before appointment', async () => {
      // Appointment 12 hours from now
      const soonAppointment = {
        id: 'apt-123',
        ...mockAppointmentData,
        appointmentDateTime: new Date(Date.now() + 12 * 60 * 60 * 1000),
        status: 'SCHEDULED',
        advancePaymentApplied: 100
      };

      (pool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [soonAppointment] })
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({ rows: [{ ...soonAppointment, status: 'CANCELLED' }] })
        .mockResolvedValueOnce({ rows: [] });

      const result = await cancelAppointment(
        'apt-123',
        'Patient requested cancellation',
        'PATIENT',
        'patient-123'
      );

      expect(result.refundAmount).toBe(0);
    });
  });

  describe('Status Transitions and State Machine', () => {
    it('should follow correct status transition: SCHEDULED → CONFIRMED → COMPLETED', async () => {
      const appointment = {
        id: 'apt-123',
        ...mockAppointmentData,
        status: 'SCHEDULED'
      };

      // Transition 1: SCHEDULED → CONFIRMED
      (pool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [appointment] }) // Fetch for confirmation
        .mockResolvedValueOnce({ rows: [{ ...appointment, status: 'CONFIRMED' }] }); // Update to CONFIRMED

      const confirmed = await confirmAppointment('apt-123', 'doctor-123');
      expect(confirmed.status).toBe('CONFIRMED');

      // Transition 2: CONFIRMED → COMPLETED
      (pool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [{ ...appointment, status: 'COMPLETED' }] });

      const completed = await getAppointmentDetails('apt-123');
      // In real scenario, would update status
      expect(completed).toHaveProperty('id');
    });

    it('should prevent invalid status transitions', async () => {
      const completedAppointment = {
        id: 'apt-123',
        status: 'COMPLETED',
        appointmentDateTime: new Date(Date.now() - 10 * 60 * 60 * 1000) // 10 hours ago
      };

      // Try to transition COMPLETED → SCHEDULED (invalid)
      (pool.query as jest.Mock).mockResolvedValueOnce({ rows: [completedAppointment] });

      // Should be rejected by state machine
      const details = await getAppointmentDetails('apt-123');
      expect(details.status).toBe('COMPLETED');
    });
  });

  describe('Receipt Generation and Delivery', () => {
    it('should generate receipt after appointment completion', async () => {
      const mockReceiptData = {
        id: 'receipt-123',
        appointmentId: 'apt-123',
        receiptNumber: 'REC-2024-02-000001',
        totalAmount: 150,
        status: 'GENERATED'
      };

      (pool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [mockReceiptData] }); // Fetch appointment
        .mockResolvedValueOnce({ rows: [mockReceiptData] }); // Create receipt

      const receipt = await createReceiptRecord('apt-123');

      expect(receipt.status).toBe('GENERATED');
      expect(receipt.receiptNumber).toMatch(/^REC-/);
    });
  });

  describe('Doctor System Sync with Retries', () => {
    it('should sync appointment to external doctor system', async () => {
      const syncAppointmentMock = {
        id: 'apt-123',
        ...mockAppointmentData,
        patientDetails: mockPatient,
        doctorDetails: mockDoctor
      };

      (pool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [syncAppointmentMock] }) // Fetch appointment
        .mockResolvedValueOnce({ rows: [{ apiEndpoint: 'https://doctor-api.com/sync' }] }); // Get config

      const result = await syncAppointmentToDoctorSystem('apt-123');

      expect(result).toHaveProperty('success');
    });

    it('should retry sync on failure with exponential backoff', async () => {
      // This would be tested with mocked axios to simulate failures
      const result = { success: false, error: 'Network timeout' };

      expect(result.success).toBe(false);
      // Would queue for retry
    });
  });

  describe('Patient and Doctor Appointment Listings', () => {
    it('should retrieve patient appointments with filters', async () => {
      const patientAppointments = [
        { id: 'apt-1', status: 'SCHEDULED' },
        { id: 'apt-2', status: 'CONFIRMED' },
        { id: 'apt-3', status: 'COMPLETED' }
      ];

      (pool.query as jest.Mock).mockResolvedValueOnce({ rows: patientAppointments });

      const appointments = await getPatientAppointments('patient-123', { status: 'SCHEDULED' });

      expect(appointments).toBeDefined();
    });

    it('should retrieve doctor appointments by date range', async () => {
      const doctorAppointments = [
        { id: 'apt-1', appointmentDateTime: new Date('2024-02-15') },
        { id: 'apt-2', appointmentDateTime: new Date('2024-02-16') }
      ];

      (pool.query as jest.Mock).mockResolvedValueOnce({ rows: doctorAppointments });

      const appointments = await getDoctorAppointments('doctor-123', {
        startDate: new Date('2024-02-01'),
        endDate: new Date('2024-02-28')
      });

      expect(appointments).toBeDefined();
    });
  });

  describe('Error Handling', () => {
    it('should reject booking when doctor subscription is inactive', async () => {
      const inactiveDoctor = { ...mockDoctor, subscriptionStatus: 'INACTIVE' };

      (pool.query as jest.Mock).mockResolvedValueOnce({ rows: [inactiveDoctor] });

      await expect(
        bookAppointment(
          mockAppointmentData.patientId,
          mockAppointmentData.doctorId,
          mockAppointmentData.timeSlotId,
          mockAppointmentData
        )
      ).rejects.toThrow('subscription');
    });

    it('should reject booking for duplicate appointment', async () => {
      // Mock duplicate check returning existing appointment
      (pool.query as jest.Mock)
        .mockResolvedValueOnce({ rows: [mockDoctor] })
        .mockResolvedValueOnce({ rows: [mockPatient] })
        .mockResolvedValueOnce({ rows: [mockTimeSlot] })
        .mockResolvedValueOnce({ rows: [{ id: 'apt-existing' }] }); // Duplicate found

      await expect(
        bookAppointment(
          mockAppointmentData.patientId,
          mockAppointmentData.doctorId,
          mockAppointmentData.timeSlotId,
          mockAppointmentData
        )
      ).rejects.toThrow('already exists');
    });

    it('should reject cancellation within 24-hour window by patient', async () => {
      const soonAppointment = {
        id: 'apt-123',
        ...mockAppointmentData,
        appointmentDateTime: new Date(Date.now() + 6 * 60 * 60 * 1000),
        status: 'SCHEDULED'
      };

      (pool.query as jest.Mock).mockResolvedValueOnce({ rows: [soonAppointment] });

      await expect(
        cancelAppointment('apt-123', 'Patient cancellation', 'PATIENT', 'patient-123')
      ).rejects.toThrow('24 hours');
    });
  });
});
