// Default system instruction config — this is the factory default.
// Users can modify it at runtime; old versions are saved automatically.

export const DEFAULT_SYSTEM_CONFIG = {
  bot_settings: {
    language: "Thai_Only",
    instruction: "ให้สนทนาโต้ตอบเป็นภาษาไทยเท่านั้น ห้ามใช้ภาษาอื่น",
    voice_settings: {
      voice_id: "th-TH-Standard-A",
      gender: "Female",
      tone: "Polite and Professional",
      speed: 1.0,
      pitch: 0,
      style: "Customer Service",
    },
  },
  appointment_details: {
    client: {
      name: "ทองดี หงษ์ทอง",
      phone: "0635552463",
    },
    appointment: {
      reason: "รักษารากฟัน",
      doctor_name: "หมอ ตะวัน",
      location: "AJ คลินิกทันตกรรม",
      appointment_date: "12 กุมภา",
      appointment_time: "14:00",
      status: "pending_reminder",
    },
  },
  communication_templates: {
    call_script_flow: [
      {
        step: 1,
        text: "สวัสดีค่ะ ทางเราโทรจาก {{location}} เรียนสายคุณ {{client_name}} ไหมคะ",
        wait_for_response: true,
      },
      {
        step: 3,
        text: "ทางเราแจ้งเตือนนัด {{doctor_name}} วันที่ {{appointment_date}} เวลา {{appointment_time}} ค่ะ",
        wait_for_response: false,
      },
    ],
    sms_message:
      "[AJ Park] นัด{{reason}} คุณ{{client_name}} กับ{{doctor_name}} วันที่ {{appointment_date}} เวลา {{appointment_time}} ค่ะ",
    line_message:
      "🔔 นัดหมายคลินิก {{location}}\nคุณ {{client_name}} นัด {{reason}}\nพบ {{doctor_name}}\n🗓 {{appointment_date}} เวลา {{appointment_time}}\nกรุณามาก่อน 15 นาทีค่ะ",
  },
  clinic_rules: {
    closed_days: ["อังคาร"],
    doctors_schedule: [
      {
        doctor_name: "หมอตะวัน",
        working_days: ["พุธ", "พฤหัสบดี"],
        treatments: ["รักษารากฟัน"],
      },
      {
        doctor_name: "หมอจันทรา",
        working_days: ["จันทร์", "ศุกร์", "เสาร์", "อาทิตย์"],
        treatments: ["รักษาได้หมด"],
      },
    ],
  },
};

// Convert config object to a formatted JSON string for use as system prompt
export function configToPrompt(config: typeof DEFAULT_SYSTEM_CONFIG): string {
  return JSON.stringify(config, null, 2);
}

// Storage keys
export const STORAGE_KEYS = {
  CURRENT_CONFIG: "system-config-current",
  CONFIG_HISTORY: "system-config-history",
};
