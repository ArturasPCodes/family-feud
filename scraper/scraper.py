
import requests
from bs4 import BeautifulSoup
import json
from pathlib import Path

BASE_URL = "https://mstiescott.neocities.org"
DATA_DIRECTORY = Path(__file__).resolve().parents[1] / "data" / "questions"

SEASONS = range(27, 15, -1)
ANSWER_COUNTS = range(8, 4, -1)

HEADERS = {
    "User-Agent": "Mozilla/5.0"
}


def scrape_page(season, answer_count):
    page_name = f"feud{season}_{answer_count}"
    url = f"{BASE_URL}/{page_name}"

    print(f"Scraping {page_name}...", end=" ")

    try:
        response = requests.get(
            url,
            headers=HEADERS,
            timeout=30
        )

        if response.status_code == 404:
            print("Not found - skipped")
            return

        response.raise_for_status()

    except requests.RequestException as error:
        print(f"Failed - {error}")
        return

    soup = BeautifulSoup(response.content, "html.parser")

    questions = []
    seen = set()

    # Find question fonts by size instead of face.
    question_fonts = soup.find_all(
        "font",
        attrs={"size": "4"}
    )

    for question_font in question_fonts:

        # Get question text, preserving HTML line breaks.
        text = question_font.get_text("\n", strip=True)

        lines = [
            line.strip()
            for line in text.splitlines()
            if line.strip()
        ]

        if not lines:
            continue

        # Some questions have introductory text:
        # "We asked 100 married women..."
        # The actual question is the last line.
        question = lines[-1]

        if len(question) < 10:
            continue

        question_table = question_font.find_parent("table")

        if not question_table:
            continue

        # Find score table.
        score_table = question_table.find_next("table")

        if not score_table:
            continue

        score_element = (
            score_table.find("font", attrs={"size": "7"})
            or score_table.find("b")
        )

        if not score_element:
            continue
        
        score_text = score_element.get_text(strip=True)

        if not score_text.isdigit():
            continue

        survey_score = int(score_text)

        # Find the answer container.
        answer_container = score_table.find_next("table")

        if not answer_container:
            continue

        # The actual answer table is nested inside the container.
        answer_table = answer_container.find("table")

        if not answer_table:
            continue

        answers = []

        for row in answer_table.find_all("tr", recursive=False):

            cells = row.find_all("td", recursive=False)

            # Each row contains:
            # Answer | Points | Answer | Points
            for i in range(0, len(cells) - 1, 2):

                answer = cells[i].get_text(" ", strip=True)
                points_text = cells[i + 1].get_text(
                    " ",
                    strip=True
                )

                # Ignore empty placeholder cells.
                if not answer or not points_text.isdigit():
                    continue

                answers.append({
                    "answer": answer,
                    "points": int(points_text)
                })

        # Validate answer count.
        if len(answers) != answer_count:
            continue

        if question in seen:
            continue

        seen.add(question)

        questions.append({
            "question": question,
            "survey_score": survey_score,
            "answers": answers
        })

    if not questions:
        print("No matching questions found")
        return

    # Save JSON in the shared server-side question bank.
    DATA_DIRECTORY.mkdir(parents=True, exist_ok=True)
    filepath = DATA_DIRECTORY / f"{page_name}.json"

    with filepath.open("w", encoding="utf-8") as file:
        json.dump(
            questions,
            file,
            indent=4,
            ensure_ascii=False
        )

    print(f"OK - {len(questions)} questions saved")


def main():
    print("Starting Family Feud scraper")
    print("=" * 45)

    for season in SEASONS:
        for answer_count in ANSWER_COUNTS:
            scrape_page(season, answer_count)

    print("=" * 45)
    print("Scraping completed!")


if __name__ == "__main__":
    main()
