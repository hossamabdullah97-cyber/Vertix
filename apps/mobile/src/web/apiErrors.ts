// Copied from apps/web/lib/apiErrors.ts by scripts/sync-web.mjs: change it there.
/**
 * The API answers in English. This puts its messages in the language the page
 * is shown in, so someone using the app in Arabic never reads an English
 * error. A message missing from the list falls back to a general one rather
 * than showing English; apiErrors.spec.ts fails when the API gains a message
 * this file does not know.
 */

type Locale = 'en' | 'ar';

/** Exact API messages, in Arabic. */
export const AR_MESSAGES: Record<string, string> = {
  // Accounts and sign-in
  'Account not found': 'الحساب غير موجود',
  'Email is already in use': 'هذا البريد الإلكتروني مستخدم بالفعل',
  'This is already a company or team workspace.': 'هذه مساحة عمل لشركة أو فريق بالفعل.',
  'You already have a personal workspace.': 'لديك مساحة شخصية بالفعل.',
  'Only an owner or admin can move a card out of this workspace.': 'نقل بطاقة خارج مساحة العمل هذه متاح للمالك أو المسؤول فقط.',
  "The card's owner is not a member of that workspace.": 'صاحب البطاقة ليس عضواً في مساحة العمل تلك.',
  'You can only move a card to another workspace you are a member of.': 'يمكنك نقل البطاقة فقط إلى مساحة عمل أخرى أنت عضو فيها.',
  'The personal plan is for your own workspace. Choose a team plan for a company or team.': 'الخطة الشخصية لمساحتك الخاصة. اختر خطة فريق لمساحة شركة أو فريق.',
  'A personal workspace has the personal plan. Make it a team workspace in Settings for the team plans.': 'المساحة الشخصية لها الخطة الشخصية. حوّلها إلى مساحة فريق من الإعدادات لتظهر خطط الفرق.',
  'This invitation is no longer open.': 'لم تعد هذه الدعوة متاحة.',
  'You already have an account. Sign in to accept the invitation.': 'لديك حساب بالفعل. سجّل الدخول لقبول الدعوة.',
  'This is your personal workspace. Make it a company or team workspace in Settings to invite people.': 'هذه مساحتك الشخصية. حوّلها إلى مساحة عمل لشركة أو فريق من الإعدادات لدعوة أشخاص.',
  'Enter the company or team name': 'أدخل اسم الشركة أو الفريق',
  'Enter your name': 'أدخل اسمك',
  'Google has not verified this email address': 'لم تتحقق Google من هذا البريد الإلكتروني',
  'Google sign-in failed': 'تعذّر تسجيل الدخول بحساب Google',
  'Google sign-in is not set up on this server': 'تسجيل الدخول بحساب Google غير مُفعّل على هذا الخادم',
  'Invalid credentials': 'البريد الإلكتروني أو كلمة المرور غير صحيحة',
  'Invalid invitation': 'الدعوة غير صالحة',
  'Invalid or expired link': 'الرابط غير صالح أو انتهت صلاحيته',
  'Invalid refresh token': 'انتهت الجلسة. سجّل الدخول مرة أخرى',
  'This device was signed out': 'تم تسجيل الخروج من هذا الجهاز. سجّل الدخول مرة أخرى',
  'Session not found': 'هذا الجهاز لم يعد مسجّل الدخول',
  'Invalid token': 'الرمز غير صالح',
  'Token not found': 'الرمز غير موجود',
  'There is no account with this email yet. Set a password of at least 8 characters to create one.':
    'لا يوجد حساب بهذا البريد الإلكتروني بعد. اختر كلمة مرور من 8 أحرف على الأقل لإنشاء حساب.',
  'This account has been suspended. Ask your workspace owner to restore it.':
    'تم إيقاف هذا الحساب. اطلب من مالك مساحة العمل إعادة تفعيله.',
  'This account has no email address': 'لا يوجد بريد إلكتروني لهذا الحساب',
  'This account is linked to a different Google account': 'هذا الحساب مرتبط بحساب Google آخر',
  'Apple sign-in failed': 'تعذّر تسجيل الدخول بحساب Apple',
  'Sign in with Apple is not set up on this server': 'تسجيل الدخول بحساب Apple غير مُفعّل على هذا الخادم',
  'Apple has not shared a verified email address': 'لم تشارك Apple بريدًا إلكترونيًا مؤكدًا',
  'This account is linked to a different Apple account': 'هذا الحساب مرتبط بحساب Apple آخر',
  'Not an Expo push token': 'رمز إشعارات التطبيق غير صالح',
  'Not a PKCE value': 'رمز التحقق من التطبيق غير صالح',
  'This sign-in link is not valid any more. Sign in again.': 'رابط تسجيل الدخول هذا لم يعد صالحًا. سجّل الدخول مرة أخرى.',
  'The email could not be sent. Try again in a moment.': 'تعذّر إرسال البريد. حاول مرة أخرى بعد لحظات.',
  'User not found': 'المستخدم غير موجود',
  'Template not found': 'الرسالة الجاهزة غير موجودة',
  'Goal not found': 'الهدف غير موجود',
  'Choose at least two leads': 'اختر عميلين محتملين على الأقل',
  'Choose the member this goal is for': 'اختر العضو الذي يخصه هذا الهدف',
  'Choose at least one other lead to merge': 'اختر عميلاً محتملاً آخر واحداً على الأقل للدمج',
  'Push notifications are not set up on this server': 'إشعارات الأجهزة غير مُفعّلة على هذا الخادم',
  'Confirm your email address first: open the link we sent you, or send a new one from the notice at the top of the app.':
    'أكّد بريدك الإلكتروني أولاً: افتح الرابط الذي أرسلناه إليك، أو أرسل رابطاً جديداً من التنبيه أعلى التطبيق.',
  'Password must be at least 8 characters': 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل',
  'That code is not right': 'الكود غير صحيح',
  'Type your email address exactly to confirm': 'اكتب بريدك الإلكتروني كما هو تماماً للتأكيد',
  'That password is not right': 'كلمة المرور غير صحيحة',
  'Enter a code from your authenticator app': 'اكتب كوداً من تطبيق المصادقة',
  'This sign-in has expired. Start again.': 'انتهت مهلة تسجيل الدخول. ابدأ من جديد.',
  'Two-step verification is not on for this account': 'التحقق بخطوتين غير مُفعّل لهذا الحساب',
  'Two-step verification is already on': 'التحقق بخطوتين مُفعّل بالفعل',
  'Start the setup again': 'ابدأ الإعداد من جديد',
  'Two-step verification is required in this workspace': 'مساحة العمل هذه تتطلب التحقق بخطوتين',
  'Turn on two-step verification for your own account first': 'فعّل التحقق بخطوتين لحسابك أولاً',

  // Workspaces, members and permissions
  'An active organization is required': 'اختر مساحة عمل أولاً',
  'An organization with this name already exists.': 'توجد مساحة عمل بهذا الاسم بالفعل.',
  'Organization not found': 'مساحة العمل غير موجودة',
  'Selected organization does not exist': 'مساحة العمل المختارة غير موجودة',
  'Selected organization or account owner no longer exists': 'مساحة العمل المختارة أو مالك الحساب لم يعد موجوداً',
  'This organization is currently suspended or deleted': 'مساحة العمل هذه موقوفة أو محذوفة',
  'You do not have access to this organization': 'ليست لديك صلاحية الوصول إلى مساحة العمل هذه',
  'Your role does not permit this action': 'دورك لا يسمح بهذا الإجراء',
  Forbidden: 'ليست لديك صلاحية لهذا الإجراء',
  Unauthorized: 'انتهت الجلسة. سجّل الدخول مرة أخرى',
  'Super Admin access required': 'هذا الإجراء يتطلب صلاحية مدير المنصة',
  'Platform administration is not available to this account': 'إدارة المنصة غير متاحة لهذا الحساب',
  'Member not found': 'العضو غير موجود',
  'That member is not part of this workspace.': 'هذا العضو ليس ضمن مساحة العمل.',
  'This user is already a member': 'هذا المستخدم عضو بالفعل',
  'Manager is not a member of this organization': 'المدير ليس عضواً في مساحة العمل هذه',
  'Only an owner can grant the owner role': 'المالك وحده يستطيع منح دور المالك',
  'Only an owner can modify an owner': 'المالك وحده يستطيع تعديل مالك آخر',
  'Only an owner can remove an owner': 'المالك وحده يستطيع إزالة مالك آخر',
  'Owners cannot be suspended': 'لا يمكن إيقاف المالكين',
  'The organization must keep at least one owner': 'يجب أن يبقى لمساحة العمل مالك واحد على الأقل',
  'You cannot remove yourself': 'لا يمكنك إزالة نفسك',
  'Department not found': 'القسم غير موجود',
  'Team not found': 'الفريق غير موجود',
  'Approval request not found': 'طلب الموافقة غير موجود',
  'Approval request has already been resolved': 'تم البت في طلب الموافقة بالفعل',

  // Cards
  'Unknown step': 'خطوة غير معروفة',
  'Card not found': 'البطاقة غير موجودة',
  'Invoice not found': 'الفاتورة غير موجودة',
  'Error not found': 'الخطأ غير موجود',
  'Device not found': 'هذا الجهاز غير موجود',
  'No such app': 'لا يوجد تطبيق بهذا الاسم',
  'Write it in one language at least': 'اكتبه بلغة واحدة على الأقل',
  'A web address, please': 'اكتب عنوان موقع صحيحًا',
  'Request not found': 'الرسالة غير موجودة',
  'Custom roles are for company workspaces': 'الأدوار الخاصة لمساحات عمل الشركات',
  'A role with this name already exists': 'يوجد دور بهذا الاسم بالفعل',
  'Role not found': 'الدور غير موجود',
  'You can’t change your own role': 'لا يمكنك تغيير دورك بنفسك',
  'Owners keep full access': 'يحتفظ المالكون بالصلاحيات الكاملة',
  'Unknown permission': 'صلاحية غير معروفة',
  'This link isn’t valid': 'هذا الرابط غير صالح',
  'Incident not found': 'المنشور غير موجود',
  'Maintenance needs a start and an end': 'الصيانة تحتاج إلى موعد بداية ونهاية',
  'The end has to be after the start': 'يجب أن تكون النهاية بعد البداية',
  'Unknown chip status': 'حالة الشريحة غير معروفة',
  'This key’s workspace has no active owner': 'لا يوجد مالك نشط لمساحة العمل التي يتبعها هذا المفتاح',
  'Note not found': 'الملاحظة غير موجودة',
  'Field not found': 'الحقل غير موجود',
  'Unknown field': 'حقل غير معروف',
  'There is already a field with this name.': 'يوجد حقل بهذا الاسم بالفعل.',
  'A choice field needs at least one option': 'حقل الاختيار يحتاج اختيارًا واحدًا على الأقل',
  'Each option once': 'كل اختيار مرة واحدة',
  'Only whoever wrote a note can change it': 'لا يعدّل الملاحظة إلا من كتبها',
  'Only whoever wrote a note, or an admin, can delete it': 'لا يحذف الملاحظة إلا من كتبها أو مسؤول',
  Error: 'خطأ',
  'Could not generate a unique card link': 'تعذّر إنشاء رابط فريد للبطاقة. حاول مرة أخرى',
  'slug is already in use': 'رابط البطاقة هذا مستخدم بالفعل',
  'slug may contain lowercase letters, digits and dashes only': 'يمكن أن يحتوي رابط البطاقة على أحرف إنجليزية صغيرة وأرقام وشرطات فقط',
  'You cannot create a card for another user': 'لا يمكنك إنشاء بطاقة لمستخدم آخر',
  'You do not have permission to edit this card': 'ليست لديك صلاحية تعديل هذه البطاقة',
  'You do not have permission to view this card': 'ليست لديك صلاحية عرض هذه البطاقة',
  'This access key is already used on this card': 'مفتاح الوصول هذا مستخدم بالفعل على هذه البطاقة',
  'Variant not found': 'النسخة غير موجودة',
  'Action not found': 'الرابط غير موجود، أو مرّ وقت طويل على حذفه',
  'Section not found': 'القسم غير موجود، أو مرّ وقت طويل على حذفه',
  'Payment link not found': 'رابط الدفع غير موجود، أو مرّ وقت طويل على حذفه',
  'Asset not found': 'الملف غير موجود',
  'No file uploaded': 'لم يتم رفع أي ملف',
  'Only image files are allowed': 'يُسمح بملفات الصور فقط',
  'Only PDF files are allowed': 'يُسمح بملفات PDF فقط',
  'File too large': 'حجم الملف أكبر من المسموح',
  'Apple Wallet is not set up': 'Apple Wallet غير مُفعّل بعد',
  'Google Wallet is not set up': 'Google Wallet غير مُفعّل بعد',
  'The company report is for team workspaces': 'تقرير الشركة لمساحات العمل الخاصة بالفرق',
  'No such list': 'هذه القائمة غير موجودة',
  'Occasion not found': 'المناسبة غير موجودة',
  'The occasion ends before it starts': 'تاريخ انتهاء المناسبة قبل تاريخ بدايتها',
  'Use a date like 2026-09-20': 'اكتب التاريخ بهذا الشكل: 2026-09-20',
  'Payment link is required': 'رابط الدفع مطلوب',
  'Enter a valid link starting with https://': 'أدخل رابطاً صحيحاً يبدأ بـ https://',
  'Enter a mobile number': 'أدخل رقم هاتف محمول',

  // Leads and meetings
  'Lead not found': 'العميل المحتمل غير موجود',
  'Task not found': 'المهمة غير موجودة',
  'Pipeline stage not found': 'مرحلة المسار غير موجودة',
  'Give a name, an email or a phone number': 'أدخل الاسم أو البريد الإلكتروني أو رقم الهاتف',
  'Provide an email or a phone number': 'أدخل البريد الإلكتروني أو رقم الهاتف',
  'This card does not take meeting requests': 'هذه البطاقة لا تستقبل طلبات الاجتماعات',
  'before must be a date': 'يجب أن تكون قيمة before تاريخاً',
  'Workspace not found': 'مساحة العمل غير موجودة',
  'That is not a Zapier hook address': 'هذا ليس عنوان ربط من زابير (Zapier)',
  'Zapier hook not found': 'ربط زابير (Zapier) غير موجود',
  'Choose a time for the meeting': 'اختر موعداً للاجتماع',
  'That time is no longer free': 'هذا الموعد لم يعد متاحاً',
  'Someone else has asked for this time since': 'طلب شخص آخر هذا الموعد في هذه الأثناء',
  'This meeting time has passed': 'موعد هذا الاجتماع قد مضى',
  'Add a phone number or an email first': 'أضف رقم هاتف أو بريدًا إلكترونيًا أولًا',
  'Nothing to follow up': 'لا متابعة لهذا العميل',
  'Each message comes after the one before it': 'كل رسالة تأتي بعد التي قبلها',
  'This link is not valid': 'هذا الرابط غير صالح',
  'This lead was already added': 'أُضيف هذا العميل من قبل',
  'This lead has no meeting request': 'لا يوجد طلب اجتماع لهذا العميل',
  'Already accepted': 'تم قبوله بالفعل',
  'Already declined': 'تم رفضه بالفعل',
  'Card scanning is not set up on this server': 'مسح البطاقات غير مُفعّل على هذا الخادم',
  'No business card found in the photo': 'لم نجد بطاقة عمل في الصورة',
  'The card could not be read right now': 'تعذّرت قراءة البطاقة الآن. حاول مرة أخرى',
  'Send a JPEG, PNG or WebP photo': 'أرسل صورة بصيغة JPEG أو PNG أو WebP',
  'Send a photo of the card': 'أرسل صورة للبطاقة',

  // NFC chips and tags
  'A chip UID is required.': 'رقم الشريحة مطلوب.',
  'A tag with this UID already exists': 'توجد شريحة بهذا الرقم بالفعل',
  'Chip not found': 'الشريحة غير موجودة',
  'Tag not found': 'الشريحة غير موجودة',
  'Unknown or disabled tag': 'الشريحة غير معروفة أو معطّلة',
  'Give either a list of UIDs or a batch to allocate.': 'أدخل قائمة بأرقام الشرائح أو دفعة لتخصيصها.',
  'No chip UIDs were supplied.': 'لم يتم إدخال أي أرقام شرائح.',
  'This chip has been blocked and cannot be used.': 'تم حظر هذه الشريحة ولا يمكن استخدامها.',
  'This chip is claimed by a workspace. Block it instead of deleting it.': 'هذه الشريحة مسجلة لمساحة عمل. احظرها بدلاً من حذفها.',
  'This chip is not registered with the platform. Only chips issued by Vertex Connect can be used.':
    'هذه الشريحة غير مسجلة في المنصة. يمكن استخدام الشرائح الصادرة من Vertex Connect فقط.',
  'This chip was issued to another workspace.': 'هذه الشريحة صادرة لمساحة عمل أخرى.',
  'Only the workspace owner can remove a chip. Ask them to remove it.': 'مالك مساحة العمل فقط يمكنه إزالة شريحة. اطلب منه إزالتها.',
  'This link has expired. Open the linking page again to get a new one.': 'انتهت صلاحية هذا الرابط. افتح صفحة الربط من جديد لتحصل على رابط آخر.',
  'This chip belongs to someone else in your workspace.': 'هذه الشريحة تخص شخصًا آخر في مساحة عملك.',
  'You can only link your own cards to a chip.': 'يمكنك ربط بطاقاتك أنت فقط بالشريحة.',

  // Notifications
  'Add your WhatsApp number first': 'أضف رقم واتساب أولاً',
  'Enter the number with its country code, like +20 100 123 4567': 'أدخل الرقم مع كود الدولة، مثل ‎+20 100 123 4567',
  'WhatsApp alerts are not set up on this server': 'تنبيهات واتساب غير مُفعّلة على هذا الخادم',
  'WhatsApp did not accept the message. Check the number and try again.': 'رفض واتساب الرسالة. تأكد من الرقم وحاول مرة أخرى.',

  // Billing
  'Billing is not configured': 'الدفع غير مُفعّل بعد',
  'There is no subscription to cancel.': 'لا يوجد اشتراك لإلغائه.',
  'This workspace is already on this plan.': 'مساحة العمل مشتركة في هذه الباقة بالفعل.',

  // Integrations, webhooks and API keys
  'API key not found': 'مفتاح API غير موجود',
  'At least one scope is required.': 'اختر صلاحية واحدة على الأقل.',
  'Automation not found': 'الأتمتة غير موجودة',
  'Both client ID and client secret are required.': 'معرّف العميل والرمز السري مطلوبان معاً.',
  'Credential storage is not configured on this server.': 'تخزين بيانات الاعتماد غير مُفعّل على هذا الخادم.',
  'Delivery not found': 'عملية الإرسال غير موجودة',
  'Invalid or expired API credentials': 'بيانات اعتماد API غير صالحة أو منتهية',
  'Invalid or expired OAuth state.': 'انتهت صلاحية طلب الربط. حاول مرة أخرى.',
  'No OAuth app configured for this provider.': 'لم يتم إعداد تطبيق OAuth لهذه الخدمة.',
  'Nothing to sync — the field mapping produced no values.': 'لا يوجد ما تتم مزامنته — ربط الحقول لم ينتج أي قيم.',
  'Only a failed delivery can be retried.': 'يمكن إعادة المحاولة لعمليات الإرسال الفاشلة فقط.',
  'Only a failed webhook delivery can be retried; automation runs are a historical record.':
    'يمكن إعادة محاولة إرسال Webhook الفاشل فقط؛ تشغيلات الأتمتة سجل تاريخي.',
  'This credential cannot be used on this endpoint.': 'لا يمكن استخدام بيانات الاعتماد هذه هنا.',
  'Webhook URL is not valid.': 'رابط Webhook غير صالح.',
  'Webhook URL must be https.': 'يجب أن يبدأ رابط Webhook بـ https.',
  'Webhook endpoint not found': 'نقطة Webhook غير موجودة',
  'Webhook signing is not configured on this server (INTEGRATION_ENCRYPTION_KEY).': 'توقيع Webhook غير مُفعّل على هذا الخادم.',
  'Disable it instead — that stops it resolving while keeping its history.': 'عطّلها بدلاً من ذلك — يوقفها ذلك مع الاحتفاظ بسجلها.',

  // Validation and general
  'Invalid input': 'تحقق من البيانات المُدخلة',
  Required: 'هذا الحقل مطلوب',
  'Invalid email': 'البريد الإلكتروني غير صحيح',
  'Invalid url': 'الرابط غير صحيح',
  'Too Many Requests': 'طلبات كثيرة جداً. حاول مرة أخرى بعد قليل',
  'ThrottlerException: Too Many Requests': 'طلبات كثيرة جداً. حاول مرة أخرى بعد قليل',
  'Not Found': 'غير موجود',
  'Could not reach the server': 'تعذّر الاتصال بالخادم. تأكد من اتصالك بالإنترنت وحاول مرة أخرى',
  'Internal server error': 'حدث خطأ في الخادم. حاول مرة أخرى',

  // Telegram and Teams (integrations/channels)
  'That does not look like a bot token. Copy it from @BotFather.': 'هذا لا يبدو رمز بوت. انسخه من \u2068@BotFather\u2069.',
  'Telegram could not be reached. Try again in a moment.': 'تعذّر الوصول إلى Telegram. حاول مرة أخرى بعد قليل.',
  'Telegram does not know this token. Copy it again from @BotFather.': 'لا يعرف Telegram هذا الرمز. انسخه مجدداً من \u2068@BotFather\u2069.',
  'Telegram does not know this token any more. Copy it again from @BotFather.': 'لم يعد Telegram يعرف هذا الرمز. انسخه مجدداً من \u2068@BotFather\u2069.',
  'Telegram refused the token.': 'رفض Telegram هذا الرمز.',
  'This bot already sends its messages to another service (a webhook), so its chats cannot be listed. Use a new bot.':
    'هذا البوت يرسل رسائله بالفعل إلى خدمة أخرى (webhook)، لذلك لا يمكن عرض محادثاته. استخدم بوتاً جديداً.',
  'Saving connections is not set up on this server yet.': 'حفظ الاتصالات غير مُعدّ على هذا الخادم بعد.',
  'Choose the chat to post to.': 'اختر المحادثة التي يُنشر فيها.',
  'Paste the link from a Teams workflow ("When a Teams webhook request is received").': 'الصق الرابط من سير عمل في Teams («\u2068When a Teams webhook request is received\u2069»).',
  'Connect it again: its details were removed.': 'اربطه مجدداً: حُذفت بياناته.',

  // Brevo, ActiveCampaign and Klaviyo (integrations/audience)
  'Paste the API URL from ActiveCampaign (Settings → Developer), like https://youraccount.api-us1.com.':
    'الصق رابط API من ActiveCampaign (Settings ثم Developer)، مثل \u2068https://youraccount.api-us1.com\u2069.',
  'Paste the API key.': 'الصق مفتاح API.',
  'Choose one of the account’s lists.': 'اختر إحدى قوائم الحساب.',
  'Choose the Mailchimp audience leads join.': 'اختر جمهور Mailchimp الذي ينضم إليه العملاء.',
  'Enter your Dynamics 365 address, like https://yourorg.crm4.dynamics.com.': 'أدخل عنوان Dynamics 365 الخاص بكم، مثل \u2068https://yourorg.crm4.dynamics.com\u2069.',
  'Dynamics 365 did not say which environment to use. Connect it again.': 'لم يحدد Dynamics 365 البيئة المطلوبة. اربطه مجدداً.',
  'Salesforce did not say where this org’s API is. Connect it again.': 'لم يحدد Salesforce عنوان API لهذه المؤسسة. اربطه مجدداً.',
  'Mailchimp did not say which data centre this account is in. Connect it again.': 'لم يحدد Mailchimp مركز البيانات لهذا الحساب. اربطه مجدداً.',
  'The start and end of the period must be dates': 'يجب أن تكون بداية الفترة ونهايتها تواريخ',
  'The period must start before it ends': 'يجب أن تبدأ الفترة قبل أن تنتهي',
  'Ask your workspace admin to invite you': 'اطلب من مسؤول مساحة العمل دعوتك',
  'Could not read the provider’s OpenID Connect settings at that address': 'تعذّرت قراءة إعدادات OpenID Connect من المزوّد على هذا العنوان',
  'Domain not found': 'النطاق غير موجود',
  'Enter a domain like example.com': 'أدخل نطاقًا مثل \u2068example.com\u2069',
  'Enter the client secret': 'أدخل Client secret',
  'Enter the directory (tenant) ID': 'أدخل معرّف الدليل (Tenant ID)',
  'Enter the issuer address': 'أدخل عنوان المزوّد (Issuer)',
  'No single sign-on is set up for this address': 'لا يوجد دخول موحّد مُعدّ لهذا العنوان',
  'Set up single sign-on first': 'أعِدّ الدخول الموحّد أولًا',
  'Single sign-on is for company workspaces': 'الدخول الموحّد متاح لمساحات عمل الشركات فقط',
  'Single sign-on failed': 'تعذّر الدخول الموحّد',
  'Test single sign-on before requiring it': 'اختبر الدخول الموحّد قبل إلزامه',
  'That account’s address is not on a domain this workspace has verified': 'عنوان هذا الحساب ليس على نطاق وثّقته مساحة العمل هذه',
  'This domain is already in the list': 'هذا النطاق موجود في القائمة بالفعل',
  'This domain is verified by another workspace': 'هذا النطاق موثّق لمساحة عمل أخرى',
  'This sign-in link is not valid. Start again.': 'رابط الدخول هذا غير صالح. ابدأ من جديد.',
  'This sign-in took too long. Start again.': 'استغرق الدخول وقتًا طويلًا. ابدأ من جديد.',
  'This workspace signs in with single sign-on': 'مساحة العمل هذه تستخدم الدخول الموحّد',
  'Verify a domain before requiring single sign-on': 'وثّق نطاقًا قبل إلزام الدخول الموحّد',
  'Your company’s sign-in provider could not be reached. Try again in a moment.': 'تعذّر الوصول إلى مزوّد الدخول الخاص بشركتك. حاول مرة أخرى بعد قليل.',
};

/** Messages with a value in them. The capture groups carry that value across. */
export const AR_PATTERNS: [RegExp, (...m: string[]) => string][] = [
  [/^"(.+)" can't take that value$/, (f) => `القيمة لا تناسب حقل «${f}»`],
  [/^(\S+) is not connected\.$/, (p) => `${p} غير متصل.`],
  [/^Zaps can start from: (.+)$/, (list) => `يمكن أن تبدأ الـ Zaps من: ${list}`],
  [/^(\S+) is not connected yet — this organization has not registered its OAuth app credentials\.$/, (p) => `${p} غير متصل بعد — لم تسجّل مساحة العمل بيانات تطبيق OAuth الخاص بها.`],
  [/^(\S+) needs to be reconnected\.$/, (p) => `يجب إعادة ربط ${p}.`],
  [/^(\S+) does not support OAuth\.$/, (p) => `${p} لا يدعم الربط عبر OAuth.`],
  [/^(\S+) does not support CRM sync\.$/, (p) => `${p} لا يدعم مزامنة CRM.`],
  [/^(\S+) is not a supported CRM connector\.$/, (p) => `${p} ليس من أنظمة CRM المدعومة.`],
  [/^(\d+) of these chips are already claimed by a workspace and cannot be reallocated\.$/, (n) => `${n} من هذه الشرائح مسجلة بالفعل لمساحة عمل ولا يمكن إعادة تخصيصها.`],
  [/^Make someone else an owner of (.+) first, or remove its other members$/, (o) => `اجعل شخصاً آخر مالكاً لـ ${o} أولاً، أو أزل أعضاءها الآخرين`],
  [/^(.+) requires two-step verification, so it cannot be turned off$/, (o) => `مساحة العمل ${o} تتطلب التحقق بخطوتين، لذلك لا يمكن إيقافه`],
  [/^Feature flag (.+) not found$/, (f) => `الخاصية ${f} غير موجودة`],
  [/^Status must be one of: (.+)$/, (s) => `يجب أن تكون الحالة إحدى القيم: ${s}`],
  [/^The (\S+) plan is not on sale$/, (p) => `باقة ${p} غير متاحة للشراء`],
  [/^This token is missing the required scope\(s\): (.+)$/, (s) => `ينقص هذا الرمز الصلاحيات المطلوبة: ${s}`],
  [/^Token endpoint returned a non-JSON response \(HTTP (\d+)\)\.$/, (s) => `ردّت الخدمة برد غير مفهوم (HTTP ${s}).`],
  [/^Token exchange failed: (.*)$/, (e) => `تعذّر إتمام الربط: ${e}`],
  [/^Too many attempts\. Try again in (\d+) minutes?\.$/, (n) => `محاولات كثيرة. حاول مرة أخرى بعد ${n} دقيقة.`],
  [/^Unknown action type: (.+)$/, (a) => `نوع إجراء غير معروف: ${a}`],
  [/^Unknown event\(s\): (.+)$/, (e) => `أحداث غير معروفة: ${e}`],
  [/^(\S+) is not a chat or channel integration\.$/, (p) => `${p} ليس تكامل محادثات أو قنوات.`],
  [/^(\S+) is not an email-marketing integration\.$/, (p) => `${p} ليس تكامل تسويق بالبريد.`],
  [/^(\S+) did not accept this key\. Copy it again, with access to contacts and lists\.$/, (p) => `لم يقبل ${p} هذا المفتاح. انسخه مجدداً بصلاحية على جهات الاتصال والقوائم.`],
  [/^(\S+) could not be reached or refused the request \((.*)\)\.$/, (p, d) => `تعذّر الوصول إلى ${p} أو رفض الطلب (${d}).`],
  [/^The bot cannot post in that chat \((.*)\)\. Add it to the group, or make it an admin of the channel\.$/, (d) => `لا يستطيع البوت النشر في هذه المحادثة (${d}). أضفه إلى المجموعة، أو اجعله مشرفاً في القناة.`],
  [/^Teams refused the message \((.*)\)\. Check that the workflow is turned on and the link is copied whole\.$/, (d) => `رفض Teams الرسالة (${d}). تأكد أن سير العمل مفعّل وأن الرابط منسوخ كاملاً.`],
  [/^The message did not arrive \((.*)\)\. Try again in a moment\.$/, (d) => `لم تصل الرسالة (${d}). حاول مرة أخرى بعد قليل.`],
  [/^Unknown scope\(s\): (.+)$/, (s) => `صلاحيات غير معروفة: ${s}`],
  [/^No TXT record with the code was found at (\S+) yet\. DNS changes can take up to an hour\.$/, (d) => `لم يُعثر بعد على سجل TXT بالرمز في \u2068${d}\u2069. قد تستغرق تغييرات DNS حتى ساعة.`],
  [/^Plan limit reached/, () => 'وصلت إلى حد باقتك. رقِّ الباقة لإضافة المزيد.'],
  [/^An occasion can last at most (\d+) days$/, (n) => `يمكن أن تستمر المناسبة ${n} يوماً على الأكثر`],
  [/^Request failed \((\d+)\)$/, (s) => `تعذّر إتمام الطلب (${s}). حاول مرة أخرى`],
  [/^Upload failed \((\d+)\)$/, (s) => `تعذّر رفع الملف (${s}). حاول مرة أخرى`],
  // zod's own wording, for fields without a message of their own
  [/^String must contain at least (\d+) character\(s\)$/, (n) => `يجب أن يحتوي الحقل على ${n} حرف على الأقل`],
  [/^String must contain at most (\d+) character\(s\)$/, (n) => `يجب ألا يزيد الحقل عن ${n} حرف`],
  [/^Number must be greater than or equal to (-?[\d.]+)$/, (n) => `يجب أن يكون الرقم ${n} أو أكثر`],
  [/^Number must be less than or equal to (-?[\d.]+)$/, (n) => `يجب أن يكون الرقم ${n} أو أقل`],
  [/^Expected .+, received .+$/, () => 'قيمة غير صحيحة في أحد الحقول'],
  [/^Invalid enum value\./, () => 'اختر قيمة من القائمة'],
];

export const AR_FALLBACK = 'حدث خطأ ما. حاول مرة أخرى.';
export const AR_INVALID = 'تحقق من البيانات المُدخلة وحاول مرة أخرى.';

/** The Arabic for one API message, or null when it is not known. */
export function arabicFor(message: string): string | null {
  const exact = AR_MESSAGES[message.trim()];
  if (exact) return exact;
  for (const [re, fn] of AR_PATTERNS) {
    const m = re.exec(message.trim());
    if (m) return fn(...m.slice(1));
  }
  return null;
}

/** The page's language, as <html lang> says. */
export function pageLocale(): Locale {
  return typeof document !== 'undefined' && document.documentElement?.lang === 'ar' ? 'ar' : 'en';
}

/**
 * The text to show for a refused call: the API's message, in `locale`.
 * `fields` are the per-field messages of a validation error, when it gave them.
 */
export function apiErrorText(message: string, fields: string[] = [], locale: Locale = pageLocale()): string {
  if (locale === 'en') return fields.length ? fields.join(', ') : message;
  if (fields.length) {
    const known = [...new Set(fields.map(arabicFor))];
    return known.every(Boolean) ? known.join('، ') : AR_INVALID;
  }
  return arabicFor(message) ?? AR_FALLBACK;
}

/** A refused API call. `message` is for people; `apiMessage` is the API's own words, for code that reacts to them. */
export class ApiError extends Error {
  constructor(
    readonly apiMessage: string,
    readonly status: number,
    fields: string[] = [],
  ) {
    super(apiErrorText(apiMessage, fields));
  }
}

/** The API's own words for a caught error, when it came from the API. */
export function apiMessageOf(err: unknown): string {
  if (err instanceof ApiError) return err.apiMessage;
  return err instanceof Error ? err.message : String(err);
}
