-- ===========================================
-- SmartLife Hub - Nutrition Consultation Schema
-- Phân hệ Hồ sơ Khám & Tư vấn Dinh dưỡng
-- Hỗ trợ: Trẻ em, Mẹ bầu, Người lớn tuổi, Người lớn
-- ===========================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ===========================================
-- 1. Bảng NUTRITION_CONTACTS - Đầu mối liên hệ / Gia đình (theo SĐT Zalo)
-- ===========================================
CREATE TABLE IF NOT EXISTS nutrition_contacts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  zalo_phone VARCHAR(20) NOT NULL UNIQUE,
  contact_name VARCHAR(255) NOT NULL,
  contact_relation VARCHAR(100) DEFAULT 'Phụ huynh / Người nhà',
  secondary_phone VARCHAR(20),
  address TEXT,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT nutrition_contact_name_not_empty CHECK (LENGTH(TRIM(contact_name)) > 0),
  CONSTRAINT nutrition_contact_phone_not_empty CHECK (LENGTH(TRIM(zalo_phone)) >= 8)
);

CREATE INDEX IF NOT EXISTS idx_nutrition_contacts_phone ON nutrition_contacts(zalo_phone);
CREATE INDEX IF NOT EXISTS idx_nutrition_contacts_name ON nutrition_contacts(contact_name);

DROP TRIGGER IF EXISTS update_nutrition_contacts_updated_at ON nutrition_contacts;
CREATE TRIGGER update_nutrition_contacts_updated_at
  BEFORE UPDATE ON nutrition_contacts
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ===========================================
-- 2. Bảng NUTRITION_PATIENTS - Hồ sơ từng người được khám
-- ===========================================
CREATE TABLE IF NOT EXISTS nutrition_patients (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  contact_id UUID NOT NULL REFERENCES nutrition_contacts(id) ON DELETE CASCADE,
  full_name VARCHAR(255) NOT NULL,
  nickname VARCHAR(120),
  gender VARCHAR(16) NOT NULL DEFAULT 'female' CHECK (gender IN ('male', 'female')),
  birth_date DATE,
  patient_group VARCHAR(20) NOT NULL DEFAULT 'child' CHECK (
    patient_group IN ('child', 'pregnant', 'elderly', 'adult')
  ),
  allergies TEXT,
  medical_history TEXT,
  profile_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT nutrition_patient_name_not_empty CHECK (LENGTH(TRIM(full_name)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_nutrition_patients_contact_id ON nutrition_patients(contact_id);
CREATE INDEX IF NOT EXISTS idx_nutrition_patients_group ON nutrition_patients(patient_group);
CREATE INDEX IF NOT EXISTS idx_nutrition_patients_name ON nutrition_patients(full_name);

DROP TRIGGER IF EXISTS update_nutrition_patients_updated_at ON nutrition_patients;
CREATE TRIGGER update_nutrition_patients_updated_at
  BEFORE UPDATE ON nutrition_patients
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ===========================================
-- 3. Bảng NUTRITION_VISITS - Chi tiết từng lần khám & tư vấn
-- ===========================================
CREATE TABLE IF NOT EXISTS nutrition_visits (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  share_token VARCHAR(64) NOT NULL UNIQUE,
  patient_id UUID NOT NULL REFERENCES nutrition_patients(id) ON DELETE CASCADE,
  visit_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  age_months NUMERIC(6, 1),
  weight_kg NUMERIC(6, 2),
  height_cm NUMERIC(6, 2),
  bmi NUMERIC(5, 2),
  extra_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
  chief_complaint TEXT,
  diet_history TEXT,
  clinical_findings TEXT,
  diagnosis_summary TEXT,
  diet_plan TEXT,
  supplement_plan JSONB NOT NULL DEFAULT '[]'::jsonb,
  home_care_notes TEXT,
  next_visit_date DATE,
  next_visit_goal TEXT,
  followup_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (
    followup_status IN ('pending', 'reminded', 'confirmed', 'completed', 'rescheduled')
  ),
  followup_note TEXT,
  created_by VARCHAR(255),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_nutrition_visits_patient_id ON nutrition_visits(patient_id);
CREATE INDEX IF NOT EXISTS idx_nutrition_visits_visit_date ON nutrition_visits(visit_date DESC);
CREATE INDEX IF NOT EXISTS idx_nutrition_visits_share_token ON nutrition_visits(share_token);
CREATE INDEX IF NOT EXISTS idx_nutrition_visits_next_visit_date ON nutrition_visits(next_visit_date);
CREATE INDEX IF NOT EXISTS idx_nutrition_visits_followup_status ON nutrition_visits(followup_status);

DROP TRIGGER IF EXISTS update_nutrition_visits_updated_at ON nutrition_visits;
CREATE TRIGGER update_nutrition_visits_updated_at
  BEFORE UPDATE ON nutrition_visits
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ===========================================
-- 4. Bảng NUTRITION_TEMPLATES - Thư viện mẫu tư vấn nhanh
-- ===========================================
CREATE TABLE IF NOT EXISTS nutrition_templates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title VARCHAR(255) NOT NULL,
  patient_group VARCHAR(20) NOT NULL DEFAULT 'all' CHECK (
    patient_group IN ('all', 'child', 'pregnant', 'elderly', 'adult')
  ),
  diagnosis_template TEXT,
  diet_plan_template TEXT,
  supplement_template JSONB NOT NULL DEFAULT '[]'::jsonb,
  home_care_template TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT nutrition_template_title_not_empty CHECK (LENGTH(TRIM(title)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_nutrition_templates_group ON nutrition_templates(patient_group);

DROP TRIGGER IF EXISTS update_nutrition_templates_updated_at ON nutrition_templates;
CREATE TRIGGER update_nutrition_templates_updated_at
  BEFORE UPDATE ON nutrition_templates
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ===========================================
-- ROW LEVEL SECURITY (RLS)
-- ===========================================
ALTER TABLE nutrition_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE nutrition_patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE nutrition_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE nutrition_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin manage nutrition_contacts" ON nutrition_contacts;
CREATE POLICY "Admin manage nutrition_contacts"
  ON nutrition_contacts FOR ALL
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Admin manage nutrition_patients" ON nutrition_patients;
CREATE POLICY "Admin manage nutrition_patients"
  ON nutrition_patients FOR ALL
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Admin manage nutrition_visits" ON nutrition_visits;
CREATE POLICY "Admin manage nutrition_visits"
  ON nutrition_visits FOR ALL
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Admin manage nutrition_templates" ON nutrition_templates;
CREATE POLICY "Admin manage nutrition_templates"
  ON nutrition_templates FOR ALL
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

-- ===========================================
-- DỮ LIỆU MẪU THƯ VIỆN TƯ VẤN (chỉ thêm khi bảng trống)
-- ===========================================
INSERT INTO nutrition_templates (
  title,
  patient_group,
  diagnosis_template,
  diet_plan_template,
  supplement_template,
  home_care_template
)
SELECT * FROM (
  VALUES
    (
      'Trẻ biếng ăn / Chậm tăng cân (1-5 tuổi)',
      'child',
      'Trẻ có dấu hiệu ăn kém, năng lượng khẩu phần chưa đạt nhu cầu theo tuổi. Cần tối ưu đậm độ năng lượng bữa ăn và thiết lập giờ ăn khoa học.',
      E'- Chia 3 bữa chính + 2 bữa phụ cách nhau 2.5 - 3 giờ, không ăn vặt sát bữa chính.\n- Mỗi bữa chính đảm bảo đủ 4 nhóm chất: tinh bột, đạm (thịt/cá/trứng/tôm), rau xanh, thêm 1-2 thìa dầu ăn tốt (dầu oliu/mè/gấc) tăng năng lượng.\n- Hạn chế kéo dài bữa ăn quá 30 phút; không dùng điện thoại/TV khi ăn.\n- Duy trì lượng sữa phù hợp (400-500ml/ngày), tránh uống sữa ngay trước bữa ăn.',
      '[{"name":"Vitamin D3 + K2","dosage":"Theo độ tuổi","timing":"Buổi sáng sau ăn","duration":"Duy trì hằng ngày","notes":"Hỗ trợ hấp thu canxi và phát triển xương"},{"name":"Kẽm sinh học (nếu cần)","dosage":"Theo cân nặng","timing":"Sau ăn sáng/trưa 30 phút","duration":"2-4 tuần","notes":"Hỗ trợ cải thiện vị giác"}]'::jsonb,
      E'- Theo dõi cân nặng 2-4 tuần/lần cùng một thời điểm trong ngày.\n- Cho trẻ ngủ sớm trước 21h30 và vận động ngoài trời 30 phút/ngày.\n- Ghi chú lại số bữa ăn tốt trong tuần để đánh giá ở lần tái khám.'
    ),
    (
      'Trẻ cần tối ưu phát triển chiều cao',
      'child',
      'Cần chú trọng tối ưu tốc độ tăng trưởng chiều cao thông qua dinh dưỡng giàu đạm - canxi, giấc ngủ sâu và vận động.',
      E'- Tăng cường thực phẩm giàu canxi và đạm chất lượng cao: sữa và chế phẩm sữa (sữa chua, phô mai), cá nhỏ ăn cả xương, tôm, cua, trứng, đậu phụ.\n- Đảm bảo đủ rau xanh đậm và trái cây tươi mỗi ngày.\n- Hạn chế nước ngọt có gas, đồ chiên rán nhiều dầu mỡ và đồ ăn quá mặn.',
      '[{"name":"Vitamin D3 + K2","dosage":"Theo khuyến nghị tuổi","timing":"Buổi sáng","duration":"Duy trì","notes":"Tối ưu gắn canxi vào xương"}]'::jsonb,
      E'- Ưu tiên ngủ sâu giấc từ 21h - 22h để hormone tăng trưởng tiết tối ưu.\n- Khuyến khích vận động bật nhảy, bơi lội, đạp xe, đu xà tối thiểu 45-60 phút/ngày.\n- Đo chiều cao đúng tư thế định kỳ mỗi 1-3 tháng.'
    ),
    (
      'Mẹ bầu dinh dưỡng thai kỳ khỏe mạnh',
      'pregnant',
      'Dinh dưỡng thai kỳ cần cân đối năng lượng, kiểm soát mức tăng cân hợp lý và bổ sung đầy đủ vi chất thiết yếu cho mẹ và thai nhi.',
      E'- Chia 3 bữa chính + 2-3 bữa phụ lành mạnh (sữa không đường, hạt dinh dưỡng, trái cây ít ngọt, sữa chua).\n- Ưu tiên tinh bột hấp thu chậm (gạo lứt/gạo xát dối, khoai lang, yến mạch), đạm nạc (cá béo ít thủy ngân, thịt nạc, trứng, đậu).\n- Uống đủ 2 - 2.5 lít nước/ngày; tăng rau xanh để ngừa táo bón thai kỳ.\n- Hạn chế đồ ngọt, trà sữa, thực phẩm sống/chưa tiệt trùng.',
      '[{"name":"Sắt hữu cơ + Acid Folic","dosage":"Theo chỉ định bác sĩ","timing":"Sau ăn sáng 1 giờ hoặc xa canxi","duration":"Trong thai kỳ","notes":"Không uống cùng thời điểm với canxi/sữa"},{"name":"Canxi hữu cơ","dosage":"Theo tam cá nguyệt","timing":"Sau ăn sáng/trưa","duration":"Trong thai kỳ","notes":"Cách sắt ít nhất 2 giờ"},{"name":"DHA / Omega-3","dosage":"1 viên/ngày","timing":"Ngay sau bữa ăn","duration":"Trong thai kỳ","notes":"Hỗ trợ phát triển não bộ và thị giác thai nhi"}]'::jsonb,
      E'- Theo dõi cân nặng 1 lần/tuần vào buổi sáng.\n- Vận động nhẹ nhàng 20-30 phút/ngày (đi bộ, yoga bầu nếu không có chống chỉ định).\n- Báo ngay cho bác sĩ nếu có dấu hiệu phù nhiều, mệt mỏi, chuột rút tăng hoặc đường huyết bất thường.'
    ),
    (
      'Người lớn tuổi tăng cường dinh dưỡng & kiểm soát bệnh nền',
      'elderly',
      'Cần đảm bảo đủ đạm chống mất cơ ở người lớn tuổi, đồng thời kiểm soát đường huyết, huyết áp và mỡ máu thông qua bữa ăn dễ tiêu hóa.',
      E'- Chế biến mềm, dễ nhai nuốt; chia 3 bữa chính + 1-2 bữa phụ nhẹ để dễ hấp thu.\n- Bổ sung đạm đều trong các bữa: cá, thịt nạc hầm mềm, trứng, đậu phụ, sữa công thức ít đường phù hợp bệnh nền.\n- Giảm muối (< 5g/ngày), hạn chế mỡ động vật, nội tạng và đồ ngọt tinh luyện.\n- Ăn nhiều rau xanh nấu chín mềm và uống đủ nước rải đều trong ngày (tránh uống quá nhiều sát giờ ngủ).',
      '[{"name":"Vitamin D3 + Canxi (nếu thiếu hụt)","dosage":"Theo đánh giá bác sĩ","timing":"Sau ăn sáng","duration":"Theo dõi định kỳ","notes":"Hỗ trợ sức khỏe xương khớp, ngừa loãng xương"}]'::jsonb,
      E'- Duy trì vận động nhẹ nhàng phù hợp thể lực 20-30 phút/ngày.\n- Theo dõi cân nặng định kỳ, không để sụt cân ngoài ý muốn.\n- Mang theo sổ thuốc và kết quả xét nghiệm gần nhất ở lần tái khám.'
    )
) AS seed(title, patient_group, diagnosis_template, diet_plan_template, supplement_template, home_care_template)
WHERE NOT EXISTS (SELECT 1 FROM nutrition_templates LIMIT 1);
