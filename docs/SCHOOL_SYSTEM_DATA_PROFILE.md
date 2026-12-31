# ព័ត៌មានលម្អិតសាលារៀនស្រង់ចេញពីប្រព័ន្ធ (School System Data Profile)

> **កាលបរិច្ឆេទស្រង់ទិន្នន័យ៖** `31/12/2026` (`2026-12-31T07:28:34Z`)  
> **ប្រភព៖** ប្រព័ន្ធគ្រប់គ្រងសាលា `teacher-management-system` (Codebase + Read-Only Snapshot ពី Firebase Firestore & Realtime Database)  
> **គោលបំណង៖** ជាឯកសារប្រមូលផ្តុំព័ត៌មានពិតប្រាកដទាំងអស់ក្នុងប្រព័ន្ធ សម្រាប់ឱ្យអ្នកយកទៅរៀបចំ Business Plan, ផែនការអភិវឌ្ឍសាលារៀន និងរដ្ឋបាលដោយខ្លួនឯង។

> **សុវត្ថិភាពទិន្នន័យ៖** ឯកសារនេះ **មិនរួមបញ្ចូល** លេខសម្ងាត់ (Passwords), API Keys, Tokens ឬព័ត៌មានផ្ទាល់ខ្លួនរបស់សិស្ស/អាណាព្យាបាលឡើយ។

---

## ១. អត្តសញ្ញាណសាលា & ព័ត៌មានទំនាក់ទំនង (School Identity)

*ប្រភព៖ Firestore `settings/global`, `settings/paymentSyncSettings` និង `src/components/settings/SchoolInfoSettingsPanel.tsx`*

| ចំណុច | ព័ត៌មានក្នុងប្រព័ន្ធ |
| --- | --- |
| ឈ្មោះបង្ហាញក្នុងប្រព័ន្ធ (`schoolName`) | សាលាអន្តរជាតិ ប្រេនស្តម-BSIS |
| ឈ្មោះពេញភាសាខ្មែរ (`schoolFullNameKh`) | សាលាអន្តរជាតិ ប្រេនស្តម |
| ឈ្មោះពេញភាសាអង់គ្លេស (`schoolFullNameEn`) | BRAINSTORM INTERNATIONAL SCHOOL |
| ឈ្មោះកាត់ (`schoolShortName`) | BSIS |
| ឈ្មោះការិយាល័យ (`officeName`) | ការិយាល័យសិក្សា |
| លេខទូរស័ព្ទចម្បង (`schoolPhone`) | 077 30 85 40 |
| លេខទូរស័ព្ទទី ២ (`schoolPhoneSecondary`) | 011 59 59 71 |
| លេខទូរស័ព្ទលើវិក្កយបត្រ | `077 30 85 40 /011 59 59 71` |
| អាសយដ្ឋាន (`schoolAddress`) | ផ្លូវជាតិលេខ២១ ស្ពានលេខ៧០ ភូមិកំពង់ថ្កុល សង្កាត់សំពៅពូន ក្រុងសំពៅពូន ខេត្តកណ្តាល |
| ពាក្យស្លោកក្នុងមគ្គុទ្ទេសក៍គ្រូ | បង្រៀនមានគុណភាព • តាមដានទាន់ពេល • សហការល្អ |
| Website / Email / Facebook / Telegram / Map URL / Slogan | *(មិនទាន់បានបំពេញក្នុង `settings/global`)* |
| Logo / School QR / Payment QR URL | *(ប្រើ `/logo.png` និង `/bsis_receipt_banner.png` លំនាំដើម)* |

---

## ២. រចនាសម្ព័ន្ធកម្មវិធីសិក្សា កម្រិតថ្នាក់ & ជម្រើសក្នុងប្រព័ន្ធ

*ប្រភព៖ `settings/global` និង `LEVEL_TO_COURSE_MAP` ក្នុង `src/utils/paymentBilling.ts`*

### ២.១ កម្រិតសិក្សា & សៀវភៅ/វគ្គសិក្សាដែលបានភ្ជាប់

| កម្រិត (`appStudentLevels`) | ឈ្មោះវគ្គ / សៀវភៅ (`LEVEL_TO_COURSE_MAP` / `detail1`) |
| --- | --- |
| `K0` | Smart English Alphabet *(ក្នុងថ្នាក់ប្រើ Smart English 0)* |
| `K1` | Smart English 1 |
| `K2`, `K2A` | Smart English 2 |
| `K3` | *(មានក្នុងបញ្ជីជម្រើស ប៉ុន្តែមិនទាន់មានសិស្សសកម្ម)* |
| `L1`, `L1A` | Family & Friends 01 |
| `L2` | Family & Friends 2 |
| `L3` | Team Together 03 |
| `SPK`, `SPK1` | Everyone Speak Kids |
| `BEG` | New Headway Beginner |
| `ELE1` | *(មានក្នុងបញ្ជីជម្រើស ប៉ុន្តែមិនទាន់មានសិស្សសកម្ម)* |
| `Pre-Int` / `PRE-INT` | Thought & Notion |
| `ខ្មែរ` | ភាសាខ្មែរ |

> **កំណត់សម្គាល់ទិន្នន័យ៖** បច្ចុប្បន្ន collection `courses` ក្នុង Student Firestore មានចំនួន **0 ឯកសារ** (វគ្គសិក្សាត្រូវបានគ្រប់គ្រងតាម `appStudentLevels`, `LEVEL_TO_COURSE_MAP` និង `books` នៅក្នុងថ្នាក់រៀន `classes`)។

### ២.២ វេនសិក្សា (`appStudentShifts`)
- **`E`** — វេនល្ងាច / ក្រៅម៉ោង (Part-time / Evening)
- **`FM`** — ពេញម៉ោងព្រឹក (Full-time Morning)
- **`FA`** — ពេញម៉ោងរសៀល (Full-time Afternoon)

### ២.៣ ភូមិសាស្ត្រ/អាសយដ្ឋានសិស្ស (`appStudentAddresses`)
- កំពង់ថ្កុល
- ខ្ពប
- ព្រែកសែម
- កប៉ាល់គឿង

### ២.៤ មធ្យោបាយធ្វើដំណើរ (`appStudentTransports`)
- **`Bus`** — ដឹកជញ្ជូន (School Bus)
- **`NO`** — មធ្យោបាយផ្ទាល់ខ្លួន

### ២.៥ ក្រុមស្លាកមេរៀន (`appTagGroups` & `appTags`)
- **កម្រិតថ្នាក់ (Level Tags):** `Kid`, `A0`, `A1`, `A2`, `A2+`, `B1`, `B2`
- **ប្រភេទមេរៀន (Type Tags):** `Grammar`, `Writing`, `Reading`, `Coversation`, `Song`, `Prompt`, `Phonic`, `Speaking`

---

## ៣. ទិន្នន័យសិស្សសង្ខេប (Student Demographics Snapshot)

*ប្រភព៖ Student Firestore `students` (សង្ខេបតួលេខសុទ្ធ គ្មានឈ្មោះ ឬលេខទូរស័ព្ទសិស្ស)*

### ៣.១ ទិដ្ឋភាពទូទៅ

| សូចនាករ | ចំនួន | ភាគរយ |
| --- | ---: | ---: |
| **សិស្សសរុបក្នុងប្រព័ន្ធ** | **235** | 100.0% |
| កំពុងសិក្សា (Active) | 153 | 65.1% |
| ឈប់រៀន | 82 | 34.9% |
| ព្យួរការសិក្សា | 0 | 0.0% |
| ភេទស្រី (សរុប / កំពុងសិក្សា) | 141 / 97 | 60.0% / 63.4% |
| ភេទប្រុស (សរុប / កំពុងសិក្សា) | 94 / 56 | 40.0% / 36.6% |

### ៣.២ ការបែងចែកសិស្សកំពុងសិក្សា (153 នាក់) តាមកម្រិត វេន តំបន់ & ដឹកជញ្ជូន

**តាមកម្រិតសិក្សា (`level`):**

| កម្រិត | ចំនួនសិស្សសកម្ម | ភាគរយ |
| --- | ---: | ---: |
| `K0` | 29 | 19.0% |
| `K1` | 18 | 11.8% |
| `L1` | 17 | 11.1% |
| `K2A` | 16 | 10.5% |
| `BEG` | 16 | 10.5% |
| `SPK1` | 15 | 9.8% |
| `L3` | 9 | 5.9% |
| `Pre-Int` | 9 | 5.9% |
| `L2` | 8 | 5.2% |
| `SPK` | 7 | 4.6% |
| `K2` | 4 | 2.6% |
| `ខ្មែរ` | 3 | 2.0% |
| `L1A` | 2 | 1.3% |
| **សរុប** | **153** | **100.0%** |

**តាមវេនសិក្សា (`shift`):**

| វេន | ចំនួនសិស្សសកម្ម | ភាគរយ |
| --- | ---: | ---: |
| `E` (ល្ងាច / ក្រៅម៉ោង) | 103 | 67.3% |
| `FM` (ពេញម៉ោងព្រឹក) | 30 | 19.6% |
| `FA` (ពេញម៉ោងរសៀល) | 20 | 13.1% |
| **សរុប** | **153** | **100.0%** |

**តាមតំបន់/អាសយដ្ឋាន (`address`):**

| តំបន់ | ចំនួនសិស្សសកម្ម | ភាគរយ |
| --- | ---: | ---: |
| កំពង់ថ្កុល | 76 | 49.7% |
| ខ្ពប | 37 | 24.2% |
| ព្រែកសែម | 14 | 9.2% |
| កប៉ាល់គឿង | 3 | 2.0% |
| *(មិនបានកំណត់)* | 23 | 15.0% |
| **សរុប** | **153** | **100.0%** |

**តាមមធ្យោបាយធ្វើដំណើរ (`transport`):**

| មធ្យោបាយ | ចំនួនសិស្សសកម្ម | ភាគរយ |
| --- | ---: | ---: |
| `NO` (ផ្ទាល់ខ្លួន) | 86 | 56.2% |
| `Bus` (ដឹកជញ្ជូន) | 67 | 43.8% |
| **សរុប** | **153** | **100.0%** |

**តាមឆ្នាំចូលរៀន (`enrollDate`):**
- ឆ្នាំ `2026`: **86 នាក់**
- *(មិនមានទិន្នន័យឆ្នាំចូលរៀន)*: **149 នាក់**

---

## ៤. បុគ្គលិក/គ្រូបង្រៀន & ថ្នាក់រៀន (Teachers & Classes)

*ប្រភព៖ Student Firestore `teachers` (9 នាក់) និង `classes` (11 ថ្នាក់)*

### ៤.១ បញ្ជីគ្រូបង្រៀន (9 នាក់ — ស្រី 7 នាក់, ប្រុស 2 នាក់)

| ល.រ | ឈ្មោះភាសាខ្មែរ | ឈ្មោះអង់គ្លេស | ភេទ | មុខវិជ្ជា | ស្ថានភាព | តួនាទីគណនីក្នុងប្រព័ន្ធ |
| :-: | --- | --- | :-: | --- | --- | :-: |
| 1 | សំរិត វឌ្ឍនៈ | SAMRITH VATHANAK | ប្រុស | ENGLISH | កំពុងបង្រៀន | Admin / Teacher |
| 2 | ណេង ស្រីមុំ | NENG SREYMOM | ស្រី | *(មិនបានបំពេញ)* | កំពុងបង្រៀន | Admin / Teacher |
| 3 | ដូ ដានីន | DOU DANIN | ស្រី | English | កំពុងបង្រៀន | Teacher |
| 4 | ដូ ដាណែត | DOU DANET | ស្រី | ENGLISH | កំពុងបង្រៀន | Teacher |
| 5 | ណន សៀវអ៊ី | NAN SIEV.I | ស្រី | ENGLISH | កំពុងបង្រៀន | Teacher |
| 6 | ជូយ ស្រីណាត | CHOUY SREYNAT | ស្រី | English | កំពុងបង្រៀន | Teacher |
| 7 | ណេង រដ្ឋា | NENG RATHA | ស្រី | អង់គ្លេស | កំពុងបង្រៀន | Teacher |
| 8 | សុខឃី ថាវី | SOKHY THAVY | ស្រី | ENGLISH | កំពុងបង្រៀន | Teacher |
| 9 | ចំរើន សុខណៃ | CHAMROEUN SOKNAI | ប្រុស | ENGLISH | កំពុងបង្រៀន | Teacher |

*សមាមាត្រ៖ សិស្សសកម្ម 153 នាក់ ÷ គ្រូ 9 នាក់ ≈ **17.0 សិស្ស/គ្រូ**។*

### ៤.២ បញ្ជីថ្នាក់រៀនសកម្ម (11 ថ្នាក់)

| កូដថ្នាក់ | ឈ្មោះថ្នាក់ | គ្រូបន្ទុក | វេន | សៀវភៅ | ID ភ្ជាប់សរុប | សិស្សសកម្មក្នុងថ្នាក់ |
| --- | --- | --- | :-: | --- | ---: | ---: |
| `101F` | K0 K1 K2 Fulltime | ដូ ដានីន | `FA` | Smart English 0 | 29 | 21 |
| `103F` | SPK & L1 Full-time | ដូ ដាណែត | `FM` | Everyone Speak Kid | 18 | 17 |
| `201E` | K2 Evening | ណេង រដ្ឋា | `E` | Smart English 2 | 17 | 17 |
| `103E` | Beginner | ដូ ដាណែត | `E` | New Headway Beginner | 15 | 15 |
| `102E` | L1 Family and Friends 01 | ណន សៀវអ៊ី | `E` | Family & Friends 01 | 16 | 14 |
| `101E` | K0 K1 K2 Part time | ដូ ដានីន | `E` | Smart English 0, 1, 2 | 19 | 11 |
| `105E` | SPK Everyone Speak Kid | ចំរើន សុខណៃ | `FA` | Everyone Speak Kids | 10 | 10 |
| `204E` | Team Together 03 | ជូយ ស្រីណាត | `E` | Team Together 03 | 9 | 9 |
| `104E` | Family & Friends 2 | សុខឃី ថាវី | `E` | Family and Friends 2 | 7 | 7 |
| `203E` | THOUGHTS & NOTIONS | សំរិត វឌ្ឍនៈ | `E` | Thought & Notion | 9 | 7 |
| `102F` | ថ្នាក់ខ្មែរ | ណេង ស្រីមុំ | `FM` | *(មិនទាន់បញ្ចូល)* | 3 | 3 |
| **សរុប** | **11 ថ្នាក់** | — | — | — | **152** | **131** |

> **កំណត់សម្គាល់ទិន្នន័យ៖**
> - មធ្យមភាគសិស្សសកម្មក្នុង១ថ្នាក់៖ `131 ÷ 11 ≈ 11.9 នាក់/ថ្នាក់` (តូចបំផុត 3 នាក់, ធំបំផុត 21 នាក់)។
> - មានសិស្សសកម្ម **22 នាក់** (`153 - 131`) ដែលមិនទាន់ភ្ជាប់ចូលក្នុង `classes.studentIds` ណាមួយ។
> - `shift` លើថ្នាក់ `105E` (`FA`) និង `101F` (`FA`) គួរផ្ទៀងផ្ទាត់ឡើងវិញបើកូដ `E` តំណាងឱ្យវេនល្ងាច។

---

## ៥. គោលនយោបាយតម្លៃ ហិរញ្ញវត្ថុ & វិក្កយបត្រ (Pricing & Payments)

*ប្រភព៖ Student Firestore `students`, `payments` និង Firestore `settings/paymentSyncSettings`*

### ៥.១ ការកំណត់វិក្កយបត្រ & គោលនយោបាយបង់ប្រាក់
- **រូបិយប័ណ្ណ៖** ប្រាក់រៀល (`KHR`) — ទិន្នន័យ `student.fee` រក្សាទុកជាតួលេខកាត់ (`80 = 80,000 រៀល`)
- **វដ្តគិតប្រាក់៖** គិតតាមថ្ងៃខួបចូលរៀន (`enrollDate` anniversary day billing)
- **ថ្ងៃរំលឹកមុនដល់កំណត់ (`upcomingDays`)៖** **2 ថ្ងៃ** (កំណត់ជាក់លាក់ក្នុង DB; default ក្នុងកូដ 3 ថ្ងៃ)
- **អត្រាពិន័យយឺត (`noticePenaltyPercent`)៖** **0.5% ក្នុង១ថ្ងៃ**
- **អ្នកទទួលប្រាក់លើវិក្កយបត្រ (`cashierName`)៖** សំរិត វឌ្ឍនៈ
- **អ្នកទទួលប្រាក់លើលិខិតជូនដំណឹង (`noticeCashierName`)៖** ណេង ស្រីមុំ
- **លំហូរវិក្កយបត្រ៖** បង្កើតវិក្កយបត្រថ្មី → តារាង **`ត្រូវ Print`** (បង្ហាញលេខ 6 ខ្ទង់ + `ថ្ងៃម៉ោងបង្កើត` + Print A4 ផ្ដេក 4/ទំព័រ) → **`Print រួច`** (បង្ហាញខែបច្ចុប្បន្ន + លាក់ខែមុនៗជា folder)
- **Google Sheet Sync names៖** `សិស្សដល់ថ្ងៃនិងលើសថ្ងៃ` / `សិស្សបង់រួច`
- **General Invoices (RTDB `generalInvoices`)៖** 2 ឯកសារ

### ៥.២ សង្ខេបថ្លៃសិក្សាប្រចាំខែរបស់សិស្សកំពុងសិក្សា (151 / 153 នាក់មានតម្លៃ)

- **អប្បបរមា (Min):** `8,000 រៀល` *(គួរពិនិត្យក្នុង `K1` ក្រែងបញ្ចូលខ្វះសូន្យ ១ ខ្ទង់ ឧ. 8 ជំនួស 80)*
- **អតិបរមា (Max):** `140,000 រៀល`
- **មធ្យមភាគ (Avg):** **`81,113 រៀល / ខែ`**
- **ផលបូកថ្លៃសិក្សាពេញទ្រឹស្តី (MRR ពីតម្លៃ `student.fee` សិស្សសកម្ម 151 នាក់):** **`12,248,000 រៀល / ខែ`**

| កម្រិត | ចំនួនសិស្សមានតម្លៃ | ទាបបំផុត (រៀល) | ខ្ពស់បំផុត (រៀល) | មធ្យម (រៀល) | សរុប (រៀល) |
| --- | ---: | ---: | ---: | ---: | ---: |
| `K0` | 29 | 60,000 | 140,000 | 91,724 | 2,660,000 |
| `K1` | 18 | 8,000 | 120,000 | 81,556 | 1,468,000 |
| `L1` | 17 | 60,000 | 120,000 | 78,824 | 1,340,000 |
| `SPK1` | 15 | 70,000 | 140,000 | 83,333 | 1,250,000 |
| `K2A` | 16 | 60,000 | 90,000 | 73,750 | 1,180,000 |
| `BEG` | 14 | 55,000 | 80,000 | 60,357 | 845,000 |
| `Pre-Int` | 9 | 70,000 | 90,000 | 80,000 | 720,000 |
| `SPK` | 7 | 80,000 | 140,000 | 95,714 | 670,000 |
| `L2` | 8 | 60,000 | 120,000 | 82,500 | 660,000 |
| `L3` | 9 | 55,000 | 100,000 | 67,222 | 605,000 |
| `ខ្មែរ` | 3 | 120,000 | 120,000 | 120,000 | 360,000 |
| `K2` | 4 | 70,000 | 80,000 | 72,500 | 290,000 |
| `L1A` | 2 | 80,000 | 120,000 | 100,000 | 200,000 |
| **សរុប** | **151** | **8,000** | **140,000** | **81,113** | **12,248,000** |

### ៥.៣ ប្រវត្តិការបង់ប្រាក់ជាក់ស្តែងក្នុងប្រព័ន្ធ (`payments`)

- **វិក្កយបត្រសរុប៖** **142 កំណត់ត្រា** | **ទឹកប្រាក់សរុប៖** **`11,800,000 រៀល`**
- **តាមខែ៖**
  - `2026-11`: **2** វិក្កយបត្រ = **`140,000 រៀល`**
  - `2026-12`: **140** វិក្កយបត្រ = **`11,660,000 រៀល`**
- **តាមវិធីសាស្ត្រទូទាត់ (`method`)៖**
  - `Cash`: **130** (91.5%)
  - `ACLEDA`: **11** (7.7%)
  - `KHQR`: **1** (0.7%)
- **តាមស្ថានភាព Print (`printStatus`)៖**
  - `printed`: **133**
  - `pending`: **9**

---

## ៦. ប្រតិបត្តិការសិក្សា & ស្តង់ដារតាមដានការងារគ្រូ (Operations & QA SOP)

*ប្រភព៖ Firestore `settings/teacherMonthlyGuide` និង `src/components/teacher-tracking/trackingModel.ts`*

- **កិច្ចការប្រចាំថ្ងៃ (4 មុខ)៖**
  1. ពិនិត្យកាលវិភាគបង្រៀន (`/dashboard/schedule`)
  2. ស្រង់វត្តមានសិស្ស (`/dashboard/attendance`)
  3. បង្រៀន & កិច្ចការថ្នាក់ (`/dashboard/classes`)
  4. រៀបចំមេរៀន & ស្នើព្រីន (`/dashboard/lessons`)
- **កិច្ចការប្រចាំសប្តាហ៍ (`W1–W4`, អាចបើក `W5`)៖**
  1. រៀន Topic ថ្មី (≥១ Topic / សប្តាហ៍)
  2. កិច្ចការផ្ទះសិស្ស / កិច្ចការក្រុម (ភ្ជាប់ពិន្ទុចូលតារាងពិន្ទុ)
  3. ថតវីដេអូ Topic & ភ្ជាប់ Link
  4. Task ពិសេសពី Admin (តាមការចាត់តាំង)
- **វិញ្ញាសាប្រឡងប្រចាំខែ ៣ ដំណាក់កាល (សប្តាហ៍ទី ៤)៖**
  - ចាប់ផ្តើមរៀបចំស្វ័យប្រវត្តិ **រៀងរាល់ថ្ងៃទី ២០** (`getAutoExamPrepareDate`)
  - ① ប្រគល់វិញ្ញាសា → ② បានបញ្ចូលពិន្ទុ (`/dashboard/scores`) → ③ ចេញលទ្ធផលរួច
- **វិន័យគ្រូ៖** កត់ត្រាអវត្តមាន (ថ្ងៃគត់) និងមកយឺត (ចំនួនដង/នាទីយឺត)
- **ការណែនាំគ្រូថ្មី៖** មានមគ្គុទ្ទេសក៍ A4 ២ ទំព័រ (`/dashboard/teacher-guide`, `6` ជំហាន + តារាង Checklist ធីកដៃ `8` ជួរ)
- **ទិន្នន័យតាមដានជាក់ស្តែង (RTDB `teacherTracking`)៖** `2026-11`, `2026-12` (+ `_template`)

---

## ៧. មាតិកាអប់រំ ឧបករណ៍ឌីជីថល & បច្ចេកវិទ្យា (Content, Modules & Tech Stack)

### ៧.១ ចំនួនមាតិកាក្នុងប្រព័ន្ធ (Primary Firestore)
- មេរៀន (`lessons`): **28**
- វិធីសាស្ត្របង្រៀន (`methodologies`): **11**
- ធនធាន (`resources`): **8**
- Print Posts (`standalonePrints`): **3**
- ផុស (`posts`): **0**
- កាលវិភាគ (RTDB `schedules`): **2**

### ៧.២ បញ្ជីទំព័រ & ម៉ូឌុលទាំងអស់ (`/dashboard/*` — 29 routes)

| ក្រុម | ផ្លូវ (Path) | តួនាទីសិទ្ធិ | មុខងារ |
| --- | --- | --- | --- |
| ទូទៅ | `/dashboard` | Admin, Teacher, Student | ទំព័រដើម KPI, ជូនដំណឹងប្រឡង, តាមដានសប្តាហ៍ |
| ប្រចាំថ្ងៃ | `/dashboard/classes` | Admin, Teacher | គ្រប់គ្រងថ្នាក់, សៀវភៅ, កិច្ចការផ្ទះ & ក្រុម, ហៅឈ្មោះ |
| ប្រចាំថ្ងៃ | `/dashboard/scores` | Admin, Teacher, Student | បញ្ចូលពិន្ទុ, មេគុណ, និទ្ទេស, របាយការណ៍ |
| ប្រចាំថ្ងៃ | `/dashboard/attendance` & `/report` | Admin, Teacher | ស្រង់វត្តមាន & របាយការណ៍ Screenshot |
| ប្រចាំថ្ងៃ | `/dashboard/schedule` | Admin, Teacher, Student | កាលវិភាគបង្រៀន/សិក្សា |
| រដ្ឋបាល | `/dashboard/payments` | Admin | បង់ប្រាក់, លិខិតជូនដំណឹង, Print A4 4/ទំព័រ, Invoice |
| រដ្ឋបាល | `/dashboard/students` | Admin | បញ្ជីសិស្ស ស្ថានភាព តម្លៃសិក្សា |
| រដ្ឋបាល | `/dashboard/teachers` | Admin, Teacher | ព័ត៌មានគ្រូបង្រៀន |
| រដ្ឋបាល | `/dashboard/teacher-tracking` | Admin | តាមដានការងារគ្រូ, Print Queue, Exam Notice |
| រដ្ឋបាល | `/dashboard/teacher-guide` | Admin, Teacher | មគ្គុទ្ទេសក៍កិច្ចការគ្រូប្រចាំខែ (A4 Infographic) |
| រដ្ឋបាល | `/dashboard/courses` | Admin, Teacher, Student | គ្រប់គ្រងវគ្គសិក្សា |
| ធនធាន | `/dashboard/lessons` & `/editor` | Admin, Teacher, Student | មេរៀន, វិធីសាស្ត្រ, Print Posts 3 ភាសា, ឯកសារភ្ជាប់ |
| ធនធាន | `/dashboard/methodologies` | Admin, Teacher | វិធីសាស្ត្របង្រៀន |
| ធនធាន | `/dashboard/resources` | Admin, Teacher | ធនធាន & Link បង្រៀន |
| ធនធាន | `/dashboard/favorites` | Admin, Teacher, Student | មេរៀនសំណព្វចិត្ត |
| ធនធាន | `/dashboard/view/[code]` | All | មើលមេរៀន/ឯកសារភ្ជាប់/Print |
| ឧបករណ៍ | `/dashboard/tools` | Admin, Teacher | មជ្ឈមណ្ឌលឧបករណ៍ |
| ឧបករណ៍ | `/tools/gemini-tts`, `/tts`, `/web-tts` | Admin, Teacher | បំប្លែងអត្ថបទជាសំឡេង AI |
| ឧបករណ៍ | `/tools/vocab-builder` | Admin, Teacher | បង្កើតបញ្ជីពាក្យ & អត្ថន័យ |
| ឧបករណ៍ | `/tools/photo-frame` | Admin, Teacher | ដាក់ស៊ុម & Logo រូបថត |
| ឧបករណ៍ | `/tools/cover-studio` | Admin, Teacher | រចនាក្រប Post / មេរៀន |
| ឧបករណ៍ | `/tools/randomizer` | Admin, Teacher | ហៅឈ្មោះសិស្ស & ចែកក្រុម |
| ប្រព័ន្ធ | `/dashboard/posts` | Admin | គ្រប់គ្រងផុស |
| ប្រព័ន្ធ | `/dashboard/audit-logs` | Admin | ប្រវត្តិកែប្រែទិន្នន័យ (Audit Trail) |
| ប្រព័ន្ធ | `/dashboard/settings` | Admin | ព័ត៌មានសាលា, អ្នកប្រើ, ជម្រើស, Tags, Font, R2 |

### ៧.៣ API Endpoints (`/api/*` — 15 routes)
- `export-pdf`, `google-doc-html`, `proxy-image`, `view-pdf`
- `gemini-tts`, `tts`, `vocab-builder`
- `r2`, `upload-pdf`, `upload-photo`, `upload-drive-frame`, `upload-topic-drive`
- `sync-payments`, `sync-sheets`, `sync-students`

### ៧.៤ ស្ថាបត្យកម្មបច្ចេកវិទ្យា (`package.json` & `firebaseClient.ts`)
- **Frontend / Framework:** Next.js `16.2.9` (Turbopack), React `19.2.4`, TypeScript `5`
- **Database (Hybrid):** Primary Firebase Firestore (`managesys-9c469`: settings, lessons, posts, resources, methodologies, standalonePrints) + Student Firestore (`student-list-c866b`: students, teachers, classes, courses, payments) + Firebase Realtime Database (`student-list-c866b-default-rtdb`: scores, attendance, schedules, teacherTracking, tasks, teachingRecords, monthlyPayments, generalInvoices, presets)
- **File Storage:** Cloudflare R2 (`@aws-sdk/client-s3`), Firebase Storage, Google Drive APIs
- **AI / Export Libraries:** `@google/genai`, `@google-cloud/text-to-speech`, `jspdf`, `modern-screenshot`, `xlsx`, `papaparse`, `recharts`, `react-quill-new`, `date-fns`

---

## ៨. ចំណុចសម្គាល់ទិន្នន័យ & សុវត្ថិភាព (Data Notes)

1. **គណនីអ្នកប្រើប្រាស់ (`settings/global.appUsers`):** មានគណនីសរុប **9 គណនី** (`2 admin`, `7 teacher`) — **ការដាស់តឿនសុវត្ថិភាព៖** បច្ចុប្បន្ន field `password` ត្រូវបានរក្សាទុកជា plain text ក្នុង Firestore `settings/global` (គួរពិចារណាប្តូរទៅ Firebase Authentication ឬ Hash password នាពេលអនាគត)។
2. **ទិន្នន័យគួរពិនិត្យផ្ទៀងផ្ទាត់មុនធ្វើ Business Plan:**
   - ថ្លៃសិក្សាអប្បបរមា `8,000 រៀល` ក្នុងកម្រិត `K1` (អាចជាតម្លៃបញ្ចូលខ្វះសូន្យ ១ ខ្ទង់)។
   - សិស្សសកម្ម `22 នាក់` មិនទាន់ភ្ជាប់ចូលក្នុងបញ្ជី `classes.studentIds`។
   - សិស្សសរុប `149 នាក់` មិនទាន់មានឆ្នាំចូលរៀន (`enrollDate`)។
   - `courses` collection ទទេ (0) និងព័ត៌មាន Website / Email / Facebook / Telegram / Slogan ក្នុង `settings/global` មិនទាន់បានបំពេញ។
