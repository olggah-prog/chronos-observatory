import unittest

from city_search import search_cities
from main import cities, people, person
from names import LANGUAGES, name_birthplace, name_people, name_places


def city(query, language):
    return cities(q=query, lang=language)["cities"][0]


class NamesInLanguages(unittest.TestCase):
    def test_cities_have_names_of_the_language(self):
        warsaw = city("warsaw", "ru")
        self.assertEqual((warsaw["name"], warsaw["country"], warsaw["timezone"]), ("Варшава", "Польша", "Europe/Warsaw"))
        self.assertIsNone(city("варш", "ru")["matched_name"])

    def test_a_city_is_not_named_like_an_old_one_with_the_same_number(self):
        self.assertEqual(city("kaliningrad", "ru")["name"], "Калининград")

    def test_english_and_unknown_languages_change_nothing(self):
        for language in ("en", "xx", "../ru"):
            self.assertEqual(cities(q="warsaw", lang=language)["cities"], search_cities("warsaw"))

    def test_regions_with_like_names_are_told_apart(self):
        place = {"name": "?", "country": "Ukraine", "latitude": 0, "longitude": 0}
        regions = [name_places([{**place, "region": region}], "ru")[0]["region"] for region in ("Kyiv City", "Kyiv Oblast")]
        self.assertEqual(regions, ["Киев", "Киевская область"])

    def test_people_have_names_of_the_language(self):
        einstein = person(id="Q937", lang="ru")
        self.assertEqual((einstein["name"], einstein["place"]["name"], einstein["place"]["country"]), ("Альберт Эйнштейн", "Ульм", "Германия"))
        self.assertIn("физик", einstein["description"])
        found = people(q="эйнштейн", field=None, with_time=False, start=0, lang="ru")["people"]
        self.assertEqual((found[0]["name"], found[0]["matched_name"]), ("Альберт Эйнштейн", None))

    def test_search_by_names_of_the_language(self):
        for language, name, person_id in (("zh", "居里", "Q7186"), ("ja", "モーツァルト", "Q254"), ("fr", "Cléopâtre", "Q635")):
            found = people(q=name, field=None, with_time=False, start=0, lang=language)["people"]
            self.assertIn(person_id, [each["id"] for each in found])
        for language, name in (("zh", "华沙"), ("ja", "ワルシャワ"), ("fr", "Varsovie")):
            warsaw = city(name, language)
            self.assertEqual((warsaw["name"], warsaw["timezone"], warsaw["matched_name"]), (name, "Europe/Warsaw", None))
        self.assertEqual(cities(q="华沙", lang="en")["cities"], [])

    def test_what_has_no_name_stays_in_english(self):
        nobody = {"id": "Q0", "name": "Nobody", "description": "in English", "matched_name": None, "proposed": []}
        self.assertEqual(name_people([nobody], "ru"), [{**nobody, "description": None}])
        place = {"name": "Nowhere", "country": None, "latitude": 1.0, "longitude": 1.0}
        self.assertEqual(name_birthplace(place, "ru")["name"], "Nowhere")

    def test_languages_are_those_of_the_files(self):
        self.assertIn("ru", LANGUAGES)


if __name__ == "__main__":
    unittest.main()
