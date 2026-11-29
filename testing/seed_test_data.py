from __future__ import annotations

import argparse
import csv
import json
import os
import secrets
import string
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from random import Random


ROOT = Path(__file__).resolve().parents[1]
TESTING_DIR = Path(__file__).resolve().parent
SEED = 20261129

FIRST_NAMES = [
    "Nimal", "Kumara", "Saman", "Chaminda", "Kasun", "Tharindu", "Dilshan",
    "Roshan", "Pradeep", "Amila", "Chathura", "Lasith", "Janaka", "Dinesh",
    "Sandun", "Pasindu", "Ruwan", "Nuwan", "Buddika", "Isuru", "Nadeesha",
    "Kamani", "Dilini", "Chamari", "Sanduni", "Thilini", "Kaushalya",
    "Nimesha", "Harshani", "Kavindi", "Shanika", "Sachini", "Lakmini",
    "Anushka", "Nirosha", "Dinusha", "Prabha", "Gayani", "Ishara", "Malithi",
]

LAST_NAMES = [
    "Perera", "Fernando", "Silva", "Jayasinghe", "Bandara", "Rajapaksa",
    "Gunawardena", "Wijesinghe", "Dissanayake", "Senanayake", "Kumara",
    "Rathnayake", "Herath", "Jayawardena", "Ekanayake", "Weerasinghe",
    "Gunasekara", "Madushanka", "Mendis", "Fonseka",
]

CITIES = [
    ("Colombo", "Western", "00100"), ("Kandy", "Central", "20000"),
    ("Galle", "Southern", "80000"), ("Matara", "Southern", "81000"),
    ("Kurunegala", "North Western", "60000"), ("Jaffna", "Northern", "40000"),
    ("Anuradhapura", "North Central", "50000"), ("Badulla", "Uva", "90000"),
    ("Ratnapura", "Sabaragamuwa", "70000"), ("Negombo", "Western", "11500"),
]

SERVICE_CATEGORIES = [
    "Plumbing", "Electrical Repairs & Wiring", "Carpentry & Woodwork",
    "Air Conditioning", "Masonry & Tile Laying", "House Painting",
    "Roofing & Ceiling Repairs", "Welding & Ironworks", "Appliance Repair",
    "Cleaning & Pest Control", "Garden Maintenance & Tree Cutting",
    "CCTV & Security Installation", "Moving & Transport",
    "Sofa Repair & Upholstery", "Septic Tank & Gully Service",
]

POST_TEMPLATES = {
    "Plumbing": ("Reliable Plumbing Service", "Pipe repairs, tap fitting, leak detection and bathroom plumbing."),
    "Electrical Repairs & Wiring": ("Certified Electrical Repairs", "Socket repairs, wiring, switchboards and fault diagnosis."),
    "Carpentry & Woodwork": ("Professional Carpentry Work", "Furniture repair, woodwork, doors and custom cupboards."),
    "Air Conditioning": ("AC Repair and Service", "AC cleaning, gas refill, installation and maintenance."),
    "Masonry & Tile Laying": ("Masonry and Tile Work", "Wall repair, tile laying, paving and finishing."),
    "House Painting": ("Interior and Exterior Painting", "Clean residential painting with surface preparation."),
    "Roofing & Ceiling Repairs": ("Roof and Ceiling Repair", "Leak repair, ceiling replacement and roof maintenance."),
    "Welding & Ironworks": ("Ironwork and Welding", "Gates, grills, railings and metal fabrication."),
    "Appliance Repair": ("Home Appliance Repair", "Repair for refrigerators, washing machines and small appliances."),
    "Cleaning & Pest Control": ("Cleaning and Pest Control", "Deep cleaning and safe pest treatment for homes."),
    "Garden Maintenance & Tree Cutting": ("Garden Maintenance", "Grass cutting, pruning, planting and garden cleanup."),
    "CCTV & Security Installation": ("CCTV Installation", "Camera installation, wiring and system configuration."),
    "Moving & Transport": ("Moving and Transport", "Safe household moving, loading and delivery."),
    "Sofa Repair & Upholstery": ("Sofa and Upholstery Service", "Cushion repair, fabric replacement and sofa restoration."),
    "Septic Tank & Gully Service": ("Septic Tank Service", "Septic tank cleaning, gully service and drainage support."),
}


def load_env(path: Path) -> dict[str, str]:
    values = {}
    if not path.exists():
        return values
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def password(rng: Random) -> str:
    alphabet = string.ascii_letters + string.digits + "!@#$%"
    return "Tst!" + "".join(rng.choice(alphabet) for _ in range(15))


def generate() -> tuple[list[dict], list[dict]]:
    rng = Random(SEED)
    accounts = []

    for index in range(100):
        role = "service_provider" if index < 80 else "seeker"
        first = rng.choice(FIRST_NAMES)
        last = rng.choice(LAST_NAMES)
        city, state, postal = rng.choice(CITIES)
        domain = rng.choice([
            "gmail.com", "gmail.lk", "yahoo.com", "yahoo.lk",
            "hotmail.com", "outlook.com",
        ])
        email = f"test.{SEED}.{index + 1:03}.{first.lower()}.{last.lower()}@{domain}"
        categories = rng.sample(SERVICE_CATEGORIES, rng.randint(1, 3)) if role == "service_provider" else []
        accounts.append({
            "index": index,
            "role": role,
            "email": email,
            "password": password(rng),
            "firstName": first,
            "lastName": last,
            "displayName": f"{first} {last}",
            "phoneNumber": f"07{rng.randint(10000000, 99999999)}",
            "nic": f"{rng.randint(1970, 2002)}{rng.randint(100000, 999999)}V",
            "city": city,
            "state": state,
            "postalCode": postal,
            "services": categories,
            "address": {
                "street": f"{rng.randint(1, 999)} Test Seed Road",
                "city": city,
                "state": state,
                "postalCode": postal,
                "country": "Sri Lanka",
            },
        })

    posts = []
    providers = [account for account in accounts if account["role"] == "service_provider"]
    for index in range(100):
        provider = providers[index % len(providers)]
        category = rng.choice(provider["services"]) if provider["services"] else rng.choice(SERVICE_CATEGORIES)
        title, description = POST_TEMPLATES[category]
        posts.append({
            "title": f"{title} - Test {index + 1}",
            "category": category,
            "specializations": category,
            "location": provider["city"],
            "specificCities": provider["city"],
            "travelDistance": f"{rng.randint(5, 40)} km",
            "pricingModel": rng.choice(["hourly", "fixed", "inspection"]),
            "description": f"{description} TEST_SEED_20261129",
            "keywords": f"{category.lower()}, {provider['city'].lower()}, test seed",
            "checklist": rng.sample(["Inspection", "Tools provided", "Safety check", "Warranty", "Free estimate"], rng.randint(2, 4)),
            "clientMaterials": rng.choice(["Client provides access", "Contractor provides tools", "To be discussed"]),
            "timeFromHour": "09",
            "timeFromAmPm": "AM",
            "timeToHour": "05",
            "timeToAmPm": "PM",
            "availableDays": rng.sample(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], rng.randint(4, 7)),
            "startingPrice": str(rng.randint(1500, 8000)),
            "inspectionFee": str(rng.randint(0, 1500)),
            "emergency": rng.choice(["yes", "no"]),
            "ownerName": provider["displayName"],
            "ownerAddress": provider["address"]["street"],
            "nic": provider["nic"],
            "mobile": provider["phoneNumber"],
            "email": provider["email"],
            "images": [],
            "pdf": "",
            "status": "approved",
            "rejectionReason": "",
            "isAdminViewed": True,
            "seedProviderEmail": provider["email"],
        })

    return accounts, posts


def write_files(accounts: list[dict], posts: list[dict]) -> None:
    (TESTING_DIR / "accounts.json").write_text(
        json.dumps(accounts, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    (TESTING_DIR / "posts.json").write_text(
        json.dumps(posts, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )

    with (TESTING_DIR / "test_accounts.csv").open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=[
            "index", "email", "password", "role", "displayName",
            "phoneNumber", "city", "state", "services", "user_id", "created",
        ])
        writer.writeheader()
        for account in accounts:
            writer.writerow({
                "index": account["index"],
                "email": account["email"],
                "password": account["password"],
                "role": account["role"],
                "displayName": account["displayName"],
                "phoneNumber": account["phoneNumber"],
                "city": account["city"],
                "state": account["state"],
                "services": "|".join(account["services"]),
                "user_id": "",
                "created": "false",
            })

    lines = [
        "# Generated Test Accounts",
        "",
        "- Accounts: 100",
        "- Providers: 80",
        "- Seekers: 20",
        "- Posts: 100",
        f"- Seed: `{SEED}`",
        "",
        "| # | Role | Name | Email | Password |",
        "|---|---|---|---|---|",
    ]
    for account in accounts:
        lines.append(
            f"| {account['index'] + 1} | {account['role']} | {account['displayName']} "
            f"| `{account['email']}` | `{account['password']}` |"
        )
    (TESTING_DIR / "accounts.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


class SupabaseSeeder:
    def __init__(self, url: str, key: str):
        self.url = url.rstrip("/")
        self.key = key

    def request(self, method: str, path: str, payload=None, prefer=None):
        headers = {
            "apikey": self.key,
            "Authorization": f"Bearer {self.key}",
            "Accept": "application/json",
        }
        if payload is not None:
            headers["Content-Type"] = "application/json"
        if prefer:
            headers["Prefer"] = prefer
        data = None if payload is None else json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            f"{self.url}{path}",
            data=data,
            headers=headers,
            method=method,
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as response:
                raw = response.read()
                return json.loads(raw.decode("utf-8")) if raw else None
        except urllib.error.HTTPError as error:
            body = error.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"{method} {path} failed ({error.code}): {body}") from error

    def existing_users(self) -> dict[str, str]:
        result = self.request("GET", "/auth/v1/admin/users?page=1&per_page=1000")
        users = result.get("users", []) if isinstance(result, dict) else []
        return {
            str(user["email"]).lower(): str(user["id"])
            for user in users
            if user.get("email")
        }

    def create_or_update_user(self, account: dict, existing_id: str | None) -> str:
        payload = {
            "email": account["email"],
            "password": account["password"],
            "email_confirm": True,
            "user_metadata": {
                "role": account["role"],
                "displayName": account["displayName"],
                "firstName": account["firstName"],
                "lastName": account["lastName"],
                "phoneNumber": account["phoneNumber"],
                "address": account["address"],
                "services": account["services"],
            },
        }
        path = f"/auth/v1/admin/users/{existing_id}" if existing_id else "/auth/v1/admin/users"
        method = "PUT" if existing_id else "POST"
        result = self.request(method, path, payload)
        return str(result["id"])

    def update_profile(self, user_id: str, account: dict) -> None:
        payload = {
            "role": account["role"],
            "displayName": account["displayName"],
            "firstName": account["firstName"],
            "lastName": account["lastName"],
            "phoneNumber": account["phoneNumber"],
            "bio": "Test seed account for local project testing.",
            "address": account["address"],
            "street": account["address"]["street"],
            "city": account["city"],
            "state": account["state"],
            "division": account["state"],
            "country": "Sri Lanka",
            "postalCode": account["postalCode"],
            "services": account["services"],
            "availableServices": account["services"],
            "userType": "individual",
            "verification_status": "approved" if account["role"] == "service_provider" else "approved",
            "isVerified": account["role"] == "service_provider",
            "isActive": True,
            "status": "active",
            "availability": {
                "monday": True, "tuesday": True, "wednesday": True,
                "thursday": True, "friday": True, "saturday": True, "sunday": False,
            },
            "workingHours": {"start": "09:00", "end": "17:00"},
            "isAdminViewed": True,
            "updatedAt": "2026-11-29T00:00:00Z",
        }
        self.request("PATCH", f"/rest/v1/profiles?id=eq.{user_id}", payload)

    def update_private_profile(self, user_id: str, account: dict) -> None:
        payload = {
            "email": account["email"],
            "nic": account["nic"],
            "idNumber": account["nic"],
            "idType": "national_id",
            "updatedAt": "2026-11-29T00:00:00Z",
        }
        self.request("PATCH", f"/rest/v1/profile_private?id=eq.{user_id}", payload)


def push(accounts: list[dict], posts: list[dict]) -> None:
    env = {}
    for path in (ROOT / ".env", ROOT / ".env.local", TESTING_DIR / ".env.local"):
        env.update(load_env(path))

    url = env.get("SUPABASE_URL") or env.get("VITE_SUPABASE_URL")
    if url and ("YOUR_PROJECT_ID" in url.upper() or "YOUR_" in url.upper()):
        url = None
        for path in (ROOT / ".env.local", ROOT / ".env"):
            fallback_env = load_env(path)
            candidate = fallback_env.get("SUPABASE_URL") or fallback_env.get("VITE_SUPABASE_URL")
            if candidate and "YOUR_PROJECT_ID" not in candidate.upper() and "YOUR_" not in candidate.upper():
                url = candidate
                break
    key = (
        env.get("SUPABASE_SERVICE_ROLE_KEY")
        or env.get("SUPABASE_SECRET_KEY")
        or os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
        or os.environ.get("SUPABASE_SECRET_KEY")
    )
    if key and ("YOUR_" in key.upper() or "PLACEHOLDER" in key.upper()):
        key = None
    if key and key.lower().startswith(("sb_publishable_", "sb_anon_", "publishable_")):
        raise RuntimeError(
            "SUPABASE_SERVICE_ROLE_KEY is a publishable/anon key. "
            "Use Project Settings -> API Keys -> Secret key (server/service role), "
            "not the publishable key."
        )
    if not url:
        raise RuntimeError("SUPABASE_URL or VITE_SUPABASE_URL is missing.")
    if not key:
        raise RuntimeError("Set SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY in testing/.env.local.")

    seeder = SupabaseSeeder(url, key)
    existing = seeder.existing_users()
    provider_ids = {}

    print("Creating or updating 100 authenticated users...")
    for account in accounts:
        user_id = seeder.create_or_update_user(account, existing.get(account["email"].lower()))
        seeder.update_profile(user_id, account)
        seeder.update_private_profile(user_id, account)
        if account["role"] == "service_provider":
            provider_ids[account["email"]] = user_id
        print(f"[{account['index'] + 1:03}] {account['role']} {account['email']}")

    if provider_ids:
        ids = ",".join(provider_ids.values())
        seeder.request("DELETE", f"/rest/v1/posts?serviceProviderId=in.({ids})")

    post_rows = []
    for post in posts:
        provider_id = provider_ids.get(post["seedProviderEmail"])
        if not provider_id:
            raise RuntimeError(f"Missing provider ID for {post['seedProviderEmail']}")
        row = {key: value for key, value in post.items() if key != "seedProviderEmail"}
        row["serviceProviderId"] = provider_id
        post_rows.append(row)

    print("Inserting 100 approved posts...")
    seeder.request(
        "POST",
        "/rest/v1/posts",
        post_rows,
        prefer="return=representation",
    )
    print("Seed completed: 100 authenticated users and 100 approved posts.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate and optionally push test data.")
    parser.add_argument("--push", action="store_true", help="Push generated data to Supabase.")
    args = parser.parse_args()

    accounts, posts = generate()
    write_files(accounts, posts)
    print("Generated testing/accounts.md")
    print("Generated testing/accounts.json")
    print("Generated testing/test_accounts.csv")
    print("Generated testing/posts.json")

    if args.push:
        try:
            push(accounts, posts)
        except (RuntimeError, urllib.error.URLError) as error:
            print(f"Push failed: {error}", file=sys.stderr)
            raise SystemExit(1)


if __name__ == "__main__":
    main()