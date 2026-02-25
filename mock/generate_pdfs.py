"""
生成 Mock PDF 简历文件
用于测试简历处理流程
"""

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import cm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.enums import TA_LEFT, TA_CENTER

# 尝试注册中文字体
try:
    # Windows 系统字体路径
    pdfmetrics.registerFont(TTFont('SimSun', 'C:/Windows/Fonts/simsun.ttc'))
    pdfmetrics.registerFont(TTFont('SimHei', 'C:/Windows/Fonts/simhei.ttf'))
    FONT_NAME = 'SimSun'
    FONT_NAME_BOLD = 'SimHei'
except:
    # 如果找不到中文字体，使用英文
    FONT_NAME = 'Helvetica'
    FONT_NAME_BOLD = 'Helvetica-Bold'
    print("未找到中文字体，使用英文字体")

def create_resume_pdf(filename, candidate_info):
    """创建简历 PDF 文件"""
    
    doc = SimpleDocTemplate(
        filename,
        pagesize=A4,
        rightMargin=2*cm,
        leftMargin=2*cm,
        topMargin=2*cm,
        bottomMargin=2*cm
    )
    
    story = []
    styles = getSampleStyleSheet()
    
    # 自定义样式
    title_style = ParagraphStyle(
        'CustomTitle',
        parent=styles['Heading1'],
        fontSize=24,
        textColor=colors.darkblue,
        spaceAfter=12,
        alignment=TA_CENTER,
        fontName=FONT_NAME_BOLD
    )
    
    heading_style = ParagraphStyle(
        'CustomHeading',
        parent=styles['Heading2'],
        fontSize=14,
        textColor=colors.darkblue,
        spaceAfter=6,
        spaceBefore=12,
        fontName=FONT_NAME_BOLD
    )
    
    normal_style = ParagraphStyle(
        'CustomNormal',
        parent=styles['Normal'],
        fontSize=10,
        fontName=FONT_NAME,
        leading=14
    )
    
    # 标题 - 姓名
    story.append(Paragraph(candidate_info['name'], title_style))
    story.append(Spacer(1, 0.3*cm))
    
    # 联系信息
    contact_info = f"{candidate_info['gender']} | {candidate_info['age']}岁 | {candidate_info['location']}"
    story.append(Paragraph(contact_info, normal_style))
    
    contact_info2 = f"电话：{candidate_info['phone']} | 邮箱：{candidate_info['email']}"
    story.append(Paragraph(contact_info2, normal_style))
    story.append(Spacer(1, 0.5*cm))
    
    # 求职意向
    story.append(Paragraph("求职意向", heading_style))
    job_info = f"应聘岗位：{candidate_info['position']} | 期望薪资：{candidate_info['expected_salary']} | 到岗时间：{candidate_info['available_date']}"
    story.append(Paragraph(job_info, normal_style))
    story.append(Spacer(1, 0.3*cm))
    
    # 自我介绍
    story.append(Paragraph("自我介绍", heading_style))
    story.append(Paragraph(candidate_info['self_introduction'], normal_style))
    story.append(Spacer(1, 0.3*cm))
    
    # 教育背景
    story.append(Paragraph("教育背景", heading_style))
    for edu in candidate_info['education']:
        edu_text = f"{edu['start_date']} - {edu['end_date']}  {edu['school']}  {edu['major']}  {edu['degree']}"
        story.append(Paragraph(edu_text, normal_style))
    story.append(Spacer(1, 0.3*cm))
    
    # 工作经历
    story.append(Paragraph("工作经历", heading_style))
    for work in candidate_info['work_experience']:
        work_title = f"{work['start_date']} - {work['end_date']}  {work['company']}  {work['position']}"
        story.append(Paragraph(work_title, normal_style))
        story.append(Paragraph(work['description'], normal_style))
        story.append(Spacer(1, 0.2*cm))
    story.append(Spacer(1, 0.3*cm))
    
    # 项目经历
    story.append(Paragraph("项目经历", heading_style))
    for proj in candidate_info['project_experience']:
        proj_title = f"{proj['start_date']} - {proj['end_date']}  {proj['name']}  [{proj['role']}]"
        story.append(Paragraph(proj_title, normal_style))
        story.append(Paragraph(proj['description'], normal_style))
        story.append(Spacer(1, 0.2*cm))
    story.append(Spacer(1, 0.3*cm))
    
    # 专业技能
    story.append(Paragraph("专业技能", heading_style))
    story.append(Paragraph(candidate_info['skills'], normal_style))
    story.append(Spacer(1, 0.3*cm))
    
    # 语言能力
    story.append(Paragraph("语言能力", heading_style))
    story.append(Paragraph(candidate_info['languages'], normal_style))
    story.append(Spacer(1, 0.3*cm))
    
    # 证书
    story.append(Paragraph("证书资质", heading_style))
    story.append(Paragraph(candidate_info['certificates'], normal_style))
    
    # 生成 PDF
    doc.build(story)
    print(f"[OK] PDF generated: {filename}")

if __name__ == "__main__":
    import json
    import os
    
    # 确保输出目录存在
    output_dir = "mock/resumes"
    os.makedirs(output_dir, exist_ok=True)
    
    # Mock 候选人数据
    candidates = [
        {
            "name": "张三",
            "gender": "男",
            "age": "28",
            "location": "北京市朝阳区",
            "phone": "13800138000",
            "email": "zhangsan.dev@gmail.com",
            "position": "前端工程师",
            "expected_salary": "25-35k",
            "available_date": "2026-03-15",
            "self_introduction": "5 年前端开发经验，精通 React、Vue 等主流框架，有良好的代码习惯和团队协作能力。",
            "education": [
                {"school": "北京大学", "major": "计算机科学与技术", "degree": "本科", "start_date": "2014-09", "end_date": "2018-06"}
            ],
            "work_experience": [
                {"company": "北京某某科技有限公司", "position": "高级前端工程师", "start_date": "2021-03", "end_date": "2026-02", "description": "负责公司核心产品的前端架构设计和开发。"}
            ],
            "project_experience": [
                {"name": "电商平台重构项目", "role": "前端负责人", "start_date": "2023-01", "end_date": "2023-06", "description": "主导公司电商平台的整体重构。"}
            ],
            "skills": "React, Vue, TypeScript, JavaScript, Node.js",
            "languages": "普通话（母语），英语（CET-6）",
            "certificates": "无"
        },
        {
            "name": "李四",
            "gender": "男",
            "age": "32",
            "location": "上海市浦东新区",
            "phone": "13900139000",
            "email": "lisi.backend@163.com",
            "position": "后端工程师",
            "expected_salary": "40-50k",
            "available_date": "2026-04-01",
            "self_introduction": "8 年 Java 开发经验，精通 Spring Boot、Spring Cloud 微服务架构。",
            "education": [
                {"school": "清华大学", "major": "软件工程", "degree": "硕士", "start_date": "2012-09", "end_date": "2015-06"}
            ],
            "work_experience": [
                {"company": "某互联网大厂", "position": "技术专家", "start_date": "2020-07", "end_date": "2026-02", "description": "负责核心业务系统的架构设计和开发。"}
            ],
            "project_experience": [
                {"name": "分布式支付平台", "role": "架构师", "start_date": "2021-01", "end_date": "2021-12", "description": "设计并实现了支持高并发的分布式支付平台。"}
            ],
            "skills": "Java, Spring Boot, MySQL, Redis, Kubernetes",
            "languages": "普通话（母语），英语（CET-6）",
            "certificates": "Oracle Java OCP 认证"
        },
        {
            "name": "王五",
            "gender": "女",
            "age": "29",
            "location": "深圳市南山区",
            "phone": "13700137000",
            "email": "wangwu.pm@qq.com",
            "position": "产品经理",
            "expected_salary": "35-45k",
            "available_date": "2026-03-20",
            "self_introduction": "6 年产品经验，主导过多个百万级用户产品的设计和管理。",
            "education": [
                {"school": "复旦大学", "major": "工商管理", "degree": "硕士", "start_date": "2015-09", "end_date": "2017-06"}
            ],
            "work_experience": [
                {"company": "某创业公司", "position": "产品总监", "start_date": "2022-03", "end_date": "2026-02", "description": "负责公司核心产品线的整体规划和管理。"}
            ],
            "project_experience": [
                {"name": "企业 SaaS 管理平台", "role": "产品负责人", "start_date": "2022-06", "end_date": "2023-06", "description": "从 0 到 1 设计并推出了企业 SaaS 管理平台。"}
            ],
            "skills": "产品设计，用户研究，数据分析",
            "languages": "普通话（母语），英语（TEM-8）",
            "certificates": "NPDP, PMP"
        }
    ]
    
    # 生成 PDF 文件
    for i, candidate in enumerate(candidates, 1):
        filename = f"{output_dir}/resume_{i:03d}.pdf"
        create_resume_pdf(filename, candidate)
    
    print(f"\n[OK] Generated {len(candidates)} PDF resumes")
    print(f"Directory: {os.path.abspath(output_dir)}")
