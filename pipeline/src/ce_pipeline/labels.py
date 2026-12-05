"""Human labels for Scorecard codes."""

# 2-digit CIP families: (short name for chips, full CIP 2020 title)
CIP_FAMILIES: dict[str, tuple[str, str]] = {
    "01": ("Agriculture", "Agricultural, Animal, Plant, Veterinary Science and Related Fields"),
    "03": ("Natural Resources", "Natural Resources and Conservation"),
    "04": ("Architecture", "Architecture and Related Services"),
    "05": ("Area & Ethnic Studies", "Area, Ethnic, Cultural, Gender, and Group Studies"),
    "09": ("Communication", "Communication, Journalism, and Related Programs"),
    "10": ("Comm. Technology", "Communications Technologies/Technicians and Support Services"),
    "11": ("Computer Science", "Computer and Information Sciences and Support Services"),
    "12": ("Personal & Culinary", "Culinary, Entertainment, and Personal Services"),
    "13": ("Education", "Education"),
    "14": ("Engineering", "Engineering"),
    "15": ("Engineering Tech", "Engineering/Engineering-Related Technologies/Technicians"),
    "16": ("Languages", "Foreign Languages, Literatures, and Linguistics"),
    "19": ("Human Sciences", "Family and Consumer Sciences/Human Sciences"),
    "22": ("Legal Studies", "Legal Professions and Studies"),
    "23": ("English", "English Language and Literature/Letters"),
    "24": ("Liberal Arts", "Liberal Arts and Sciences, General Studies and Humanities"),
    "25": ("Library Science", "Library Science"),
    "26": ("Biology", "Biological and Biomedical Sciences"),
    "27": ("Math & Statistics", "Mathematics and Statistics"),
    "28": ("Military Science", "Military Science, Leadership and Operational Art"),
    "29": ("Military Technology", "Military Technologies and Applied Sciences"),
    "30": ("Interdisciplinary", "Multi/Interdisciplinary Studies"),
    "31": ("Recreation & Fitness", "Parks, Recreation, Leisure, Fitness, and Kinesiology"),
    "32": ("Basic Skills", "Basic Skills and Developmental/Remedial Education"),
    "33": ("Citizenship", "Citizenship Activities"),
    "34": ("Health Skills", "Health-Related Knowledge and Skills"),
    "36": ("Leisure Activities", "Leisure and Recreational Activities"),
    "37": ("Self-Improvement", "Personal Awareness and Self-Improvement"),
    "38": ("Philosophy & Religion", "Philosophy and Religious Studies"),
    "39": ("Theology", "Theology and Religious Vocations"),
    "40": ("Physical Sciences", "Physical Sciences"),
    "41": ("Science Technology", "Science Technologies/Technicians"),
    "42": ("Psychology", "Psychology"),
    "43": ("Public Safety", "Homeland Security, Law Enforcement, Firefighting and Related Protective Services"),
    "44": ("Public Administration", "Public Administration and Social Service Professions"),
    "45": ("Social Sciences", "Social Sciences"),
    "46": ("Construction", "Construction Trades"),
    "47": ("Mechanics & Repair", "Mechanic and Repair Technologies/Technicians"),
    "48": ("Precision Production", "Precision Production"),
    "49": ("Transportation", "Transportation and Materials Moving"),
    "50": ("Arts", "Visual and Performing Arts"),
    "51": ("Health", "Health Professions and Related Programs"),
    "52": ("Business", "Business, Management, Marketing, and Related Support Services"),
    "53": ("High School Diplomas", "High School/Secondary Diplomas and Certificates"),
    "54": ("History", "History"),
    "60": ("Health Residency", "Health Professions Residency/Fellowship Programs"),
    "61": ("Medical Residency", "Medical Residency/Fellowship Programs"),
}

CONTROL = {"1": "public", "2": "private", "3": "forprofit"}

# Scorecard CREDLEV: (label, URL suffix). Bachelor's keeps bare URLs.
DEGREES = {3: ("Bachelor's", ""), 5: ("Master's", "masters"), 6: ("Doctoral", "doctorate"), 7: ("Professional", "professional")}

LOCALE = {"1": "City", "2": "Suburb", "3": "Town", "4": "Rural"}


def carnegie(code: int | None) -> tuple[str, str]:
    """Return (peer group, label) for a 2021 Carnegie basic code."""
    if code in (15, 16):
        return "research", "Research university" if code == 16 else "Research university (very high)"
    if code == 17:
        return "doctoral", "Doctoral/professional university"
    if code in (18, 19, 20):
        return "masters", "Master's university"
    if code == 21:
        return "liberal-arts", "Liberal arts college"
    if code in (14, 22, 23):
        return "baccalaureate", "Baccalaureate college"
    if code == 33:
        return "special", "Tribal college"
    if code is not None and 24 <= code <= 32:
        return "special", "Special focus school"
    return "other", "Other four-year school"


STATES = {
    "AL": "Alabama",
    "AK": "Alaska",
    "AZ": "Arizona",
    "AR": "Arkansas",
    "CA": "California",
    "CO": "Colorado",
    "CT": "Connecticut",
    "DE": "Delaware",
    "DC": "District of Columbia",
    "FL": "Florida",
    "GA": "Georgia",
    "HI": "Hawaii",
    "ID": "Idaho",
    "IL": "Illinois",
    "IN": "Indiana",
    "IA": "Iowa",
    "KS": "Kansas",
    "KY": "Kentucky",
    "LA": "Louisiana",
    "ME": "Maine",
    "MD": "Maryland",
    "MA": "Massachusetts",
    "MI": "Michigan",
    "MN": "Minnesota",
    "MS": "Mississippi",
    "MO": "Missouri",
    "MT": "Montana",
    "NE": "Nebraska",
    "NV": "Nevada",
    "NH": "New Hampshire",
    "NJ": "New Jersey",
    "NM": "New Mexico",
    "NY": "New York",
    "NC": "North Carolina",
    "ND": "North Dakota",
    "OH": "Ohio",
    "OK": "Oklahoma",
    "OR": "Oregon",
    "PA": "Pennsylvania",
    "RI": "Rhode Island",
    "SC": "South Carolina",
    "SD": "South Dakota",
    "TN": "Tennessee",
    "TX": "Texas",
    "UT": "Utah",
    "VT": "Vermont",
    "VA": "Virginia",
    "WA": "Washington",
    "WV": "West Virginia",
    "WI": "Wisconsin",
    "WY": "Wyoming",
    "PR": "Puerto Rico",
    "GU": "Guam",
    "VI": "U.S. Virgin Islands",
    "AS": "American Samoa",
    "MP": "Northern Mariana Islands",
    "FM": "Micronesia",
    "MH": "Marshall Islands",
    "PW": "Palau",
}
